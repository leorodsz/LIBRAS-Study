# Backlog do Backend - LIBRAS Study

**Sigla das tarefas:** `LBS`

Este backlog foi criado com base no estado atual do projeto. O backend é uma API em Go com MySQL, responsável inicialmente pelo CRUD de usuários e pela integração futura com o frontend de estudo de LIBRAS.

## Estado atual resumido

Hoje o backend possui:

- servidor HTTP na porta `8080`;
- conexão com MySQL usando variáveis do `.env`;
- rotas de criação, consulta, atualização e exclusão de usuários;
- modelo `User` e resposta pública `UserResponse`;
- validação de e-mail, campos obrigatórios, senha e duplicidade de e-mail;
- consultas SQL com placeholders `?`, reduzindo o risco de SQL injection.

As principais lacunas atuais são:

- as consultas SQL ficam dentro dos controllers;
- cada operação abre uma nova conexão lógica com o banco;
- a senha é salva e lida diretamente, sem hash;
- o endpoint de atualização não valida e-mail, senha ou duplicidade;
- não há autenticação, autorização, CORS ou padronização de erros;
- não há testes automatizados nem documentação formal da API;
- não há tratamento consistente para registros inexistentes e linhas afetadas;
- o frontend ainda não está totalmente integrado às rotas atuais.

## Como ler o backlog

- **P0 - Crítica:** segurança, perda de dados ou bloqueio do funcionamento.
- **P1 - Alta:** essencial para uma API confiável e integração correta.
- **P2 - Média:** melhora manutenção, qualidade e experiência de uso.
- **P3 - Baixa:** evolução futura ou melhoria de conveniência.

Cada tarefa possui critérios de aceite verificáveis. Uma tarefa só deve ser considerada concluída quando todos os critérios forem atendidos e os testes correspondentes passarem.

---

## Épico 0 - Higiene do repositório

### LBS-022 - Higiene do repositório e documentação base

- **Prioridade:** P0
- **Tipo:** Manutenção
- **Status:** Concluída (PR #2)
- **Descrição:** Deixar o repositório reproduzível e seguro de versionar antes das correções críticas.
- **Critérios de aceite:**
  - `.gitignore` versionado, sem ignorar documentação (`*.md`) e cobrindo `.env` e variações;
  - backlog versionado;
  - `backend/.env.example` documenta todas as variáveis;
  - esquema do banco versionado em `backend/migrations/` (goose), compatível com o banco já existente;
  - `CLAUDE.md` com convenções, comandos e regras de segurança;
  - README reflete o estado real do projeto.

### LBS-023 - Unificar e migrar o frontend

- **Prioridade:** P1
- **Tipo:** Refatoração
- **Status:** Em revisão (develop — app novo em `frontend/`; falta remover o site antigo após aprovação)
- **Descrição:** Substituir o create-react-app (descontinuado) e as páginas estáticas legadas (`index/`, `View/`, `Js/`) por um único app React + Vite + TypeScript com React Router, consumindo a API Go por uma URL configurável.
- **Critérios de aceite:**
  - landing, login/cadastro e prática no mesmo app;
  - nenhuma URL de API hardcoded (variável `VITE_API_URL`);
  - identidade do usuário vem da sessão, nunca da URL;
  - loop de detecção com `requestAnimationFrame` e limpeza ao desmontar;
  - build e testes passam no CI.

### LBS-024 - Trocar o motor de reconhecimento para MediaPipe

- **Prioridade:** P2
- **Tipo:** Inovação
- **Status:** Em andamento (MediaPipe já em uso, com regras para 6 letras; faltam o classificador, a medição de acerto e a validação por pessoa fluente)
- **Descrição:** Substituir `@tensorflow-models/handpose` (obsoleto) + regras manuais do `fingerpose` pelo MediaPipe HandLandmarker e, depois, por um classificador treinado com landmarks, para cobrir todo o alfabeto manual.
- **Critérios de aceite:**
  - processamento 100% no navegador;
  - letras estáticas da datilologia reconhecidas com taxa de acerto medida num conjunto de teste;
  - sinais validados por pessoa fluente em LIBRAS.

---

## Épico 1 - Corrigir e proteger o CRUD de usuários

### LBS-001 - Corrigir a busca por usuário

- **Prioridade:** P0
- **Tipo:** Correção
- **Status:** Concluída (PR #1; consulta única finalizada na develop)
- **Descrição:** Garantir que `GET /get-user?email=...` busque o registro e retorne o usuário público corretamente.
- **Motivo:** A validação atual consulta se o e-mail existe e o controller consulta novamente. Isso gera duas consultas, pode produzir respostas inconsistentes e mistura validação com acesso ao banco.
- **Critérios de aceite:**
  - e-mail inexistente retorna `404 Not Found`;
  - e-mail existente retorna `200 OK` e um `UserResponse`;
  - e-mail vazio ou inválido retorna `400 Bad Request`;
  - a busca usa uma única consulta `QueryRow` no fluxo principal;
  - a senha nunca aparece na resposta;
  - erros de banco retornam `500 Internal Server Error`.

### LBS-002 - Validar corretamente a atualização

- **Prioridade:** P1
- **Tipo:** Melhoria
- **Status:** Concluída (PR #3)
- **Descrição:** Aplicar na atualização as mesmas regras mínimas usadas no cadastro.
- **Critérios de aceite:**
  - `PUT /update-user` exige ID, nome, e-mail e senha;
  - e-mail inválido é rejeitado;
  - senha com menos de 8 caracteres é rejeitada;
  - senha sem caractere especial é rejeitada;
  - não permite alterar para um e-mail pertencente a outro usuário;
  - usuário inexistente retorna `404 Not Found`;
  - a atualização confirma se alguma linha foi realmente alterada.

### LBS-003 - Tratar exclusão de usuário inexistente

- **Prioridade:** P1
- **Tipo:** Correção
- **Status:** Concluída (PR #3)
- **Descrição:** Verificar `RowsAffected()` após o `DELETE`.
- **Critérios de aceite:**
  - ID vazio retorna `400 Bad Request`;
  - ID existente retorna `200 OK`;
  - ID inexistente retorna `404 Not Found`;
  - nenhuma mensagem de sucesso é enviada quando nada foi excluído.

### LBS-004 - Padronizar métodos e validações das rotas

- **Prioridade:** P1
- **Tipo:** Melhoria
- **Status:** Concluída (PR #3 — ServeMux com métodos; 405 ainda sai em texto, não JSON)
- **Descrição:** Centralizar ou uniformizar a validação do método HTTP e fazê-la antes de ler o corpo da requisição.
- **Critérios de aceite:**
  - cada rota aceita somente seu método documentado;
  - requisição com método incorreto retorna `405 Method Not Allowed`;
  - resposta inclui o header `Allow` quando aplicável;
  - método incorreto não tenta decodificar o corpo JSON;
  - todas as rotas têm comportamento consistente.

---

## Épico 2 - Segurança e configuração

### LBS-005 - Armazenar senha com hash seguro

- **Prioridade:** P0
- **Tipo:** Segurança
- **Status:** Concluída (PR #3)
- **Descrição:** Nunca salvar senha original no banco. Usar um algoritmo apropriado, como Argon2id ou bcrypt, e comparar hashes durante a autenticação.
- **Critérios de aceite:**
  - banco não recebe a senha original;
  - respostas nunca incluem senha ou hash;
  - cada senha recebe salt apropriado;
  - existe função de geração de hash;
  - existe função de comparação de senha;
  - testes comprovam senha correta e incorreta;
  - dados antigos, se existirem, têm plano de migração definido.

### LBS-006 - Corrigir o ciclo de vida da conexão com o banco

- **Prioridade:** P1
- **Tipo:** Arquitetura
- **Status:** Concluída (PR #3)
- **Descrição:** Criar uma conexão/pool na inicialização e injetá-la nos componentes que precisam do banco.
- **Critérios de aceite:**
  - `ConnectDB` é chamado uma vez na inicialização, quando possível;
  - controllers e services reutilizam o pool;
  - fechamento do pool ocorre no encerramento da aplicação;
  - parâmetros de pool, como máximo de conexões e tempo ocioso, são configuráveis;
  - falhas de conexão não causam `log.Fatal` escondido durante uma requisição.

### LBS-007 - Validar configuração do ambiente

- **Prioridade:** P1
- **Tipo:** Segurança
- **Status:** Concluída (PR #3)
- **Descrição:** Validar variáveis obrigatórias e evitar exposição de credenciais ou detalhes internos.
- **Critérios de aceite:**
  - aplicação informa claramente qual variável está ausente;
  - arquivo `.env` não é versionado;
  - mensagens HTTP não expõem SQL, credenciais ou detalhes internos;
  - configuração de desenvolvimento e produção é separada;
  - existe documentação das variáveis necessárias.

### LBS-008 - Adicionar CORS configurável

- **Prioridade:** P1
- **Tipo:** Integração
- **Status:** Concluída (PR #3 — ALLOWED_ORIGINS, preflight e credenciais)
- **Descrição:** Permitir que o frontend React em outra origem consuma a API.
- **Critérios de aceite:**
  - origem permitida é configurável;
  - requisições `OPTIONS` funcionam;
  - métodos e headers necessários são permitidos;
  - não usar `Access-Control-Allow-Origin: *` em produção com credenciais;
  - teste de integração comprova uma requisição do frontend.

### LBS-009 - Adicionar limites e timeouts HTTP

- **Prioridade:** P1
- **Tipo:** Segurança/Reliabilidade
- **Status:** Concluída (PR #3)
- **Descrição:** Configurar um `http.Server` com timeouts e limitar o tamanho do JSON recebido.
- **Critérios de aceite:**
  - servidor possui timeout de leitura, escrita e ociosidade;
  - corpo JSON possui tamanho máximo;
  - payload acima do limite retorna `413 Payload Too Large` ou erro equivalente documentado;
  - servidor encerra de forma controlada.

---

## Épico 3 - Organização da arquitetura

### LBS-010 - Separar repository, service e controller

- **Prioridade:** P1
- **Tipo:** Refatoração
- **Status:** Concluída (PR #3)
- **Descrição:** Mover SQL para `repositories`, regras de negócio para `services` e deixar controllers responsáveis por HTTP.
- **Critérios de aceite:**
  - controller não contém SQL;
  - repository concentra operações de persistência;
  - service coordena validações e regras de negócio;
  - dependências são recebidas por injeção;
  - o comportamento externo das rotas permanece compatível.

### LBS-011 - Criar erros de domínio e respostas padronizadas

- **Prioridade:** P1
- **Tipo:** API
- **Status:** Concluída (PR #3)
- **Descrição:** Substituir mensagens soltas por um formato JSON comum para sucesso e erro.
- **Formato sugerido:**

```json
{
  "error": {
    "code": "USER_NOT_FOUND",
    "message": "Usuário não encontrado"
  }
}
```

- **Critérios de aceite:**
  - respostas de erro têm `Content-Type: application/json`;
  - códigos HTTP são consistentes;
  - erros internos não expõem detalhes do banco;
  - códigos de erro podem ser tratados pelo frontend;
  - mensagens permanecem claras em português.

### LBS-012 - Melhorar o modelo de usuário e o esquema do banco

- **Prioridade:** P1
- **Tipo:** Banco de dados
- **Status:** Concluída (PR #3 — migrations 00001 a 00003; id é int64 no Go)
- **Descrição:** Formalizar tipos, restrições e nomes das colunas.
- **Critérios de aceite:**
  - ID tem tipo coerente entre Go e MySQL;
  - `email` possui índice e restrição `UNIQUE`;
  - campos obrigatórios usam `NOT NULL`;
  - senha armazenada possui tamanho compatível com o hash escolhido;
  - existe script de criação ou migração da tabela `users`;
  - convenção de nomes é documentada.

### LBS-013 - Criar migrações do banco

- **Prioridade:** P2
- **Tipo:** Infraestrutura
- **Status:** Concluída (PR #3 — goose)
- **Descrição:** Versionar alterações de tabelas em vez de depender de configuração manual.
- **Critérios de aceite:**
  - migração inicial cria a tabela de usuários;
  - novas alterações possuem versão;
  - aplicação de migrações é reproduzível;
  - existe instrução para subir e reverter alterações, quando suportado.

---

## Épico 4 - Autenticação e autorização

### LBS-014 - Criar endpoint de cadastro integrado ao frontend

- **Prioridade:** P1
- **Tipo:** Integração
- **Status:** Em revisão (develop — tela de cadastro integrada a POST /auth/register)
- **Descrição:** Substituir a URL provisória do frontend e integrar o formulário de cadastro com `POST /create-user`.
- **Critérios de aceite:**
  - frontend envia JSON no formato documentado;
  - URL da API não fica hardcoded em vários arquivos;
  - sucesso mostra confirmação ao usuário;
  - erro de validação é exibido de forma compreensível;
  - conflito de e-mail é tratado como `409 Conflict`.

### LBS-015 - Criar login de usuário

- **Prioridade:** P1
- **Tipo:** Funcionalidade
- **Status:** Concluída (PR #3 — POST /auth/login com sessão em cookie; id de requisição nos logs fica na LBS-020)
- **Descrição:** Criar endpoint de autenticação, por exemplo `POST /login`.
- **Critérios de aceite:**
  - recebe e-mail e senha;
  - compara senha com hash;
  - sucesso retorna sessão ou token documentado;
  - credenciais inválidas retornam resposta genérica;
  - não revela se o e-mail existe;
  - tentativas podem ser registradas sem salvar a senha.

### LBS-016 - Proteger rotas privadas

- **Prioridade:** P1
- **Tipo:** Segurança
- **Status:** Concluída (PR #3 — RequireAuth + rotas /me)
- **Descrição:** Criar middleware de autenticação e exigir usuário autenticado para atualização e exclusão.
- **Critérios de aceite:**
  - requisição sem credencial retorna `401 Unauthorized`;
  - usuário autenticado só altera ou exclui recursos permitidos;
  - middleware fica em `middlewares/`;
  - token inválido ou expirado é rejeitado;
  - testes cobrem acesso permitido e negado.

---

## Épico 5 - Qualidade, observabilidade e documentação

### LBS-017 - Criar testes unitários dos services

- **Prioridade:** P1
- **Tipo:** Teste
- **Status:** Concluída (PR #3)
- **Descrição:** Testar regras que não dependem diretamente de HTTP.
- **Cobertura mínima:**
  - campos obrigatórios;
  - formatos de e-mail;
  - senha curta;
  - senha sem caractere especial;
  - senha válida;
  - e-mail existente e inexistente;
  - validação de atualização.
- **Critérios de aceite:** `go test ./...` passa e cobre os cenários principais.

### LBS-018 - Criar testes HTTP dos controllers

- **Prioridade:** P1
- **Tipo:** Teste
- **Status:** Concluída (PR #3 — testes via router com repositório fake)
- **Descrição:** Testar as rotas com `httptest` e uma dependência de persistência isolada.
- **Critérios de aceite:**
  - cada rota tem teste de sucesso;
  - cada rota tem teste de JSON inválido;
  - cada rota tem teste de método incorreto;
  - busca e exclusão de registro inexistente são testadas;
  - respostas e códigos HTTP são verificados.

### LBS-019 - Documentar a API com OpenAPI

- **Prioridade:** P2
- **Tipo:** Documentação
- **Status:** A fazer
- **Descrição:** Documentar endpoints, parâmetros, corpos JSON, respostas e códigos HTTP.
- **Critérios de aceite:**
  - documentação inclui as quatro rotas atuais;
  - exemplos podem ser executados;
  - erros e autenticação são documentados;
  - frontend consegue usar a documentação como contrato.

### LBS-020 - Adicionar logs estruturados e health check

- **Prioridade:** P2
- **Tipo:** Operação
- **Status:** Em andamento (GET /health pronto; logs por requisição pendentes)
- **Descrição:** Facilitar diagnóstico sem registrar senhas ou dados sensíveis.
- **Critérios de aceite:**
  - existe `GET /health`;
  - health check informa se a API está funcionando;
  - logs incluem método, rota, status e duração;
  - senha e credenciais nunca aparecem nos logs;
  - erros de banco podem ser correlacionados por um identificador de requisição.

### LBS-021 - Automatizar qualidade no CI

- **Prioridade:** P2
- **Tipo:** DevOps
- **Status:** Em revisão (develop — GitHub Actions; falta exigir o CI verde nas regras da `main`)
- **Descrição:** Executar verificações automaticamente a cada alteração.
- **Critérios de aceite:**
  - pipeline executa `gofmt` ou verifica formatação;
  - pipeline executa `go vet ./...`;
  - pipeline executa `go test ./...`;
  - falha de qualquer verificação impede a aprovação da alteração.

---

## Épico 6 - Aprendizado

### LBS-025 - Trilha de lições com progresso

- **Prioridade:** P1
- **Tipo:** Funcionalidade
- **Status:** Em revisão (develop — 8 lições com as 6 letras e os 2 gestos atuais)
- **Descrição:** Dar um caminho a quem quer aprender: lições curtas em ordem, XP, dias seguidos e indicação do que revisar.
- **Critérios de aceite:**
  - cada lição abre depois da anterior, e a regra é conferida no servidor;
  - o XP é decidido no servidor, nunca enviado pelo navegador;
  - só são guardados o sinal e se houve acerto; imagem e pontos da mão não saem do navegador;
  - dá para concluir as lições sem câmera;
  - a prática diz qual dedo corrigir;
  - excluir a conta apaga o progresso.

### LBS-026 - Ranking semanal

- **Prioridade:** P2
- **Tipo:** Funcionalidade
- **Status:** Em revisão (develop)
- **Descrição:** Mostrar quem mais ganhou XP na semana, para motivar sem expor ninguém.
- **Critérios de aceite:**
  - participar é opcional e dá para sair;
  - aparece só o apelido escolhido, nunca nome, e-mail ou id;
  - repetir lições fáceis não leva ao topo (teto diário).
- **Limite conhecido:** como o acerto é avaliado no navegador, alguém com conhecimento técnico pode concluir lições sem fazer os sinais. O teto limita o ganho, mas não impede. Também não há filtro de apelidos ofensivos: necessário antes de abrir ao público.

### LBS-027 - Recuperar senha por e-mail

- **Prioridade:** P1
- **Tipo:** Funcionalidade
- **Status:** A fazer
- **Descrição:** Hoje quem esquece a senha perde a conta e o progresso.
- **Critérios de aceite:**
  - link de uso único, com validade curta, guardado no banco só como hash;
  - a resposta não revela se o e-mail tem conta, e há limite de tentativas;
  - redefinir a senha encerra as sessões abertas.

### LBS-028 - Política de privacidade

- **Prioridade:** P1
- **Tipo:** Documentação
- **Status:** A fazer
- **Descrição:** Página explicando quais dados são guardados, para quê e como apagá-los (LGPD). Necessária antes de abrir ao público.
- **Critérios de aceite:**
  - texto revisado pelo dono do projeto e acessível no rodapé e no cadastro.

## Ordem sugerida de execução

1. `LBS-012` - Formalizar tabela, tipos e restrições do banco.
2. `LBS-006` - Reutilizar o pool de banco.
3. `LBS-001` - Corrigir o fluxo de busca.
4. `LBS-002` e `LBS-003` - Corrigir atualização e exclusão.
5. `LBS-005` - Implementar hash de senha.
6. `LBS-010` - Separar repository, service e controller.
7. `LBS-011` - Padronizar respostas.
8. `LBS-007`, `LBS-008` e `LBS-009` - Endurecer configuração e HTTP.
9. `LBS-017` e `LBS-018` - Criar testes.
10. `LBS-014` e `LBS-015` - Integrar cadastro e criar login.
11. `LBS-016` - Proteger rotas privadas.
12. `LBS-019`, `LBS-020` e `LBS-021` - Documentar e automatizar qualidade.

## MVP recomendado

Para considerar o backend minimamente pronto para uso real, o conjunto mínimo é:

- `LBS-001`
- `LBS-002`
- `LBS-003`
- `LBS-005`
- `LBS-006`
- `LBS-007`
- `LBS-008`
- `LBS-010`
- `LBS-011`
- `LBS-012`
- `LBS-017`
- `LBS-018`

## Definição de pronto

Uma tarefa do backend está pronta quando:

- código está formatado com `gofmt`;
- regras estão cobertas por testes adequados;
- erros e status HTTP estão documentados;
- nenhuma senha, credencial ou dado sensível é exposto;
- `go test ./...` e `go vet ./...` passam;
- a mudança não quebra o contrato usado pelo frontend;
- a tarefa possui evidência de validação no pull request ou registro da alteração.

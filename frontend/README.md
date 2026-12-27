# Frontend do LibrasStudy

React + Vite + TypeScript + React Router. Reúne página inicial, trilha de lições, prática
com câmera, ranking, cadastro, login e conta.

## Como rodar

Precisa do Node 22 (22.22.2 ou mais novo) e, para cadastro e login, da API em `http://localhost:8080`
(veja o README da raiz; use `COOKIE_SECURE=false` no `backend/.env`).

```bash
npm ci            # instala as versões exatas do package-lock.json
npm run modelo    # baixa o modelo de reconhecimento (7,8 MB, só na primeira vez)
npm run dev       # http://localhost:5173
```

| Comando | O que faz |
|---|---|
| `npm run lint` / `typecheck` / `test` | Verificações do CI. Não precisam de câmera, modelo nem API |
| `npm run build` | Confere os tipos e gera `dist/` |
| `npm run build:producao` | Baixa o modelo e gera `dist/`. **Use este para publicar** |
| `npm run preview` | Abre o build em `http://localhost:4173` com os headers de segurança reais |

As opções estão em `.env.example`. Tudo que começa com `VITE_` fica **público** no site: nunca
coloque segredos ali.

## Estrutura

```
seguranca/        headers de segurança (CSP etc.), usados no build e no preview
scripts/          download do modelo, com conferência de SHA-256
src/api/          único lugar que fala com a API: chamadas, tipos e erros
src/sessao/       quem está logado, rotas protegidas e volta segura após o login
src/formularios/  validação e envio, comuns a todos os formulários
src/componentes/  peças visuais reaproveitadas
src/paginas/      uma tela por arquivo
src/aprender/     trilha, exercícios e andamento de uma lição
src/pratica/      câmera e ciclo de análise do vídeo
  reconhecimento/ regras dos sinais, dicas e MediaPipe
```

## Trilha

As lições vêm da API (`GET /lessons`). `aprender/exercicios.ts` transforma cada uma em exercícios:
primeiro perguntas, depois a câmera, que assim liga uma vez só. Pergunta errada volta até a pessoa
acertar. Exercício de câmera pode ser pulado, porque o reconhecimento pode ser quem errou, e quem não
tem câmera faz tudo com perguntas.

Para a API vão só o sinal e se houve acerto. Quem decide o XP é ela.

## Prática

1. `iniciarPratica.ts` abre a câmera, repete a análise com `requestAnimationFrame` e desliga tudo ao sair.
2. O MediaPipe encontra 21 pontos da mão (`reconhecimento/mediapipe.ts`).
3. `formaDaMao.ts` calcula quais dedos estão esticados ou dobrados, e `classificar.ts` compara com a
   tabela de `sinais.ts`. `dicas.ts` usa a mesma tabela para dizer qual dedo corrigir.

As telas só conhecem a interface `Reconhecedor` (`reconhecimento/tipos.ts`). Para trocar de
tecnologia, mude `reconhecimento/index.ts`.

**Limites atuais:** 6 letras (A, C, E, I, L, O) e 2 gestos, com a mão em pé. Sinais parecidos que não
estão na lista podem ser confundidos (um punho fechado comum aparece como E). Regras e desenhos ainda
não foram revisados por pessoa fluente em LIBRAS (LBS-024).

A prática e a primeira lição não exigem login: nada nelas depende da conta, e pedir cadastro antes de a pessoa
experimentar só afastaria quem quer aprender.

## Decisões de segurança

- **Sessão:** o token fica num cookie `HttpOnly`, que o JavaScript não lê. Quem está logado vem sempre
  de `GET /me` e fica só na memória. O ESLint proíbe `localStorage`, `sessionStorage` e `innerHTML`.
- **Câmera:** só liga com um clique, sem áudio. Imagem e pontos da mão não saem do navegador.
- **CSP:** tudo começa bloqueado. A única exceção é `wasm-unsafe-eval`, que permite o WebAssembly do
  MediaPipe; não libera `eval` nem script embutido. O endereço da API entra sozinho em `connect-src`.
- **Nada de terceiros:** fonte, WebAssembly e modelo são servidos pelo próprio site.
- **MediaPipe fixo em 0.10.35:** a partir da 1.0 o pacote envia métricas de uso ao Google. A CSP
  bloquearia o envio, mas preferimos nem ter esse código. Um teste falha se a versão mudar.
- **Dependências:** poucas, com versão exata e sem scripts de instalação (`.npmrc`).

## Publicação

Pensado para o Cloudflare Pages: pasta `frontend`, comando `npm run build:producao`, saída `dist`. O
arquivo `dist/_headers` aplica os headers. Outra hospedagem precisa receber os mesmos headers e
devolver `index.html` para caminhos desconhecidos.

**Site e API devem ficar no mesmo domínio** (ex.: `app.exemplo.com` e `api.exemplo.com`, ou `/api`
repassado pela hospedagem). Em domínios diferentes, como `pages.dev` e `onrender.com`, o cookie de
login é "de terceiros": vários navegadores o bloqueiam e o login não funciona neles.

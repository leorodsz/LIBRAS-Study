import { act, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { iniciarPratica, type OpcoesDaPratica } from "../pratica/iniciarPratica";
import { SINAIS, type IdDoSinal } from "../pratica/reconhecimento/sinais";
import { abrirSite } from "../testes/abrirSite";
import { comLogin, criarApiFalsa, erro, json, semConteudo, semInternet, semLogin } from "../testes/apiFalsa";
import { maoSintetica } from "../testes/maoSintetica";
import { LICOES, ROTAS_DA_TRILHA, SEM_PROGRESSO, comProgresso } from "../testes/trilhaFalsa";

vi.mock("../pratica/iniciarPratica", () => ({ iniciarPratica: vi.fn() }));
const parar = vi.fn();
const opcoes = (): OpcoesDaPratica => vi.mocked(iniciarPratica).mock.lastCall![0];
beforeEach(() => void vi.mocked(iniciarPratica).mockReturnValue(parar));

type Usuario = ReturnType<typeof abrirSite>["usuario"];
const titulo = (nome: string | RegExp) => screen.findByRole("heading", { level: 1, name: nome });
const botao = (name: string) => screen.getByRole("button", { name });
const PONTOS = maoSintetica({ dedos: { polegar: 20, indicador: 20, medio: 20, anelar: 20, minimo: 20 } });

function mostrar(sinal: IdDoSinal | null) {
  act(() => {
    for (let i = 0; i < 4; i++) opcoes().aoLer({ pontos: PONTOS, sinal });
  });
}

/** Responde às perguntas até chegar à câmera ou ao fim. Devolve quantas respondeu. */
async function responderPerguntas(usuario: Usuario, { errarAPrimeira = false } = {}) {
  let respondidas = 0;
  for (;;) {
    const pergunta = screen.queryByRole("heading", { level: 2, name: /^(Que sinal|Qual destes|Que palavra)/ });
    if (!pergunta) {
      const continuar = screen.queryByRole("button", { name: "Continuar" });
      if (!continuar) return respondidas;
      await usuario.click(continuar);
      continue;
    }
    const certa = respostaCerta(pergunta.textContent);
    const botoes = within(screen.getByRole("list")).getAllByRole("button");
    const errar = errarAPrimeira && respondidas === 0;
    await usuario.click(botoes.find((b) => (chave(b) === certa) !== errar)!);
    expect(screen.getByText(errar ? "Ainda não." : "Isso mesmo!")).toBeInTheDocument();
    respondidas++;
    await usuario.click(botao("Continuar"));
  }
}

const porDesenho = (img: Element | null) =>
  SINAIS.find(({ desenho }) => desenho === img?.getAttribute("src"));
const chave = (b: HTMLElement) => porDesenho(b.querySelector("img"))?.nome ?? b.textContent;
function respostaCerta(enunciado: string) {
  if (enunciado.startsWith("Qual destes")) return enunciado.slice("Qual destes é ".length, -1);
  const desenhos = [...document.querySelectorAll(".ilustracao img")].map(porDesenho);
  const letras = desenhos.map((sinal) => sinal!.rotulo).join("");
  return letras === "OLA" ? "OLÁ" : letras;
}

describe("trilha", () => {
  it("sem login, mostra tudo, abre a primeira lição e convida a criar conta", async () => {
    criarApiFalsa({ "GET /me": semLogin, ...ROTAS_DA_TRILHA });
    abrirSite("/aprender");
    await titulo("Aprender");
    expect(screen.getByRole("link", { name: /Letras A e L/ })).toHaveAttribute("href", "/aprender/letras-a-l");
    expect(screen.queryByRole("link", { name: /Letras I e O/ })).not.toBeInTheDocument();
    expect(screen.getAllByText("Crie uma conta para continuar daqui.")).toHaveLength(3);
    expect(screen.getByRole("link", { name: "Criar conta grátis" })).toBeInTheDocument();
  });

  it("com login, mostra o placar, o que revisar e a próxima lição", async () => {
    criarApiFalsa({
      "GET /me": comLogin,
      ...ROTAS_DA_TRILHA,
      "GET /me/progress": comProgresso({
        xp: 45,
        xpSemana: 20,
        diasSeguidos: 3,
        licoesConcluidas: ["letras-a-l"],
        sinais: [{ sinal: "l", acertos: 1, erros: 3 }],
      }),
    });
    abrirSite("/aprender");
    const placar = await screen.findByRole("region", { name: "Seu progresso" });
    expect(placar).toHaveTextContent("dias seguidos3");
    expect(placar).toHaveTextContent("XP nesta semana20");
    expect(placar).toHaveTextContent("Faça uma lição hoje para manter seus dias seguidos.");
    expect(screen.getByRole("link", { name: "letra L" })).toHaveAttribute("href", "/praticar?sinal=l");
    expect(screen.getByRole("link", { name: /Letras A e L.*Concluída/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Letras I e O.*Vale 10 XP/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Revisão/ })).not.toBeInTheDocument();
  });

  it("se a API falhar, explica e deixa tentar de novo", async () => {
    const api = criarApiFalsa({ "GET /me": semLogin, ...ROTAS_DA_TRILHA, "GET /lessons": semInternet });
    const { usuario } = abrirSite("/aprender");
    expect(await screen.findByRole("alert")).toHaveTextContent("Não conseguimos falar com");
    api.rotas["GET /lessons"] = ROTAS_DA_TRILHA["GET /lessons"];
    await usuario.click(botao("Tentar de novo"));
    expect(await titulo("Aprender")).toBeInTheDocument();
  });

  it.each([
    ["/aprender/letras-i-o", semLogin, "Esta lição ainda está bloqueada"],
    ["/aprender/letras-i-o", comLogin, "Esta lição ainda está bloqueada"],
    ["/aprender/nao-existe", comLogin, "Página não encontrada"],
  ])("%s não abre fora da ordem", async (caminho, sessao, esperado) => {
    criarApiFalsa({ "GET /me": sessao, ...ROTAS_DA_TRILHA });
    abrirSite(caminho);
    expect(await titulo(esperado)).toBeInTheDocument();
  });
});

describe("lição", () => {
  async function abrirLicao(rotas = {}) {
    const api = criarApiFalsa({ "GET /me": comLogin, ...ROTAS_DA_TRILHA, ...rotas });
    const site = abrirSite("/aprender/letras-a-l");
    await site.usuario.click(await screen.findByRole("button", { name: "Começar" }));
    return { api, ...site };
  }
  const salvar = (xpGanho = 10) => () =>
    json(200, {
      xpGanho,
      primeiraVez: true,
      progresso: { ...SEM_PROGRESSO, xp: 10, diasSeguidos: 1, licoesConcluidas: ["letras-a-l"] },
    });
  const ROTA = "POST /me/lessons/letras-a-l/complete";

  it("vai das perguntas à câmera e salva o resultado uma vez", { timeout: 20_000 }, async () => {
    const { api, usuario, caminho } = await abrirLicao({ [ROTA]: salvar() });
    expect(await responderPerguntas(usuario, { errarAPrimeira: true })).toBe(5); // 4 + a repetida
    expect(iniciarPratica).not.toHaveBeenCalled();

    await usuario.click(botao("Ligar câmera"));
    act(() => opcoes().aoMudarEtapa("ligada"));
    for (let i = 0; i < 4; i++) {
      const pedido = screen.getByRole("heading", { level: 2, name: /^Faça a letra/ });
      const letra = /letra (\w)/.exec(pedido.textContent)![1]!;
      const outra = letra === "A" ? "l" : "a";
      mostrar(outra); // a mão errada não passa
      expect(pedido).toBeInTheDocument();
      expect(screen.queryByText("Isso!")).not.toBeInTheDocument();
      if (i === 3) await usuario.click(botao("Pular este sinal"));
      else {
        mostrar(letra.toLowerCase() as IdDoSinal);
        expect(screen.getByText("Isso!")).toBeInTheDocument();
        await waitFor(() => expect(screen.queryByText("Isso!")).not.toBeInTheDocument(), { timeout: 3000 });
      }
    }

    expect(await titulo("Lição concluída")).toBeInTheDocument();
    expect(iniciarPratica).toHaveBeenCalledOnce(); // ligou uma vez para os quatro
    expect(parar).toHaveBeenCalled();
    expect(await screen.findByText("+10 XP")).toBeInTheDocument();
    expect(screen.getByText("Primeiro dia da sua sequência.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Você acertou 6 de 8 na primeira tentativa" })).toBeInTheDocument();

    expect(api.contar(ROTA)).toBe(1);
    const { resultados } = api.chamadas.find(({ rota }) => rota === ROTA)!.corpo as {
      resultados: { sinal: string; acertou: boolean }[];
    };
    expect(resultados).toHaveLength(8);
    expect(resultados.filter(({ acertou }) => !acertou)).toHaveLength(2);

    await usuario.click(screen.getByRole("link", { name: "Próxima: Letras I e O" }));
    expect(caminho()).toBe("/aprender/letras-i-o");
  });

  it("sem câmera, dá para terminar só com perguntas", async () => {
    const { api, usuario } = await abrirLicao({ [ROTA]: salvar() });
    await responderPerguntas(usuario);
    await usuario.click(botao("Continuar sem câmera"));
    expect(await responderPerguntas(usuario)).toBe(4);
    expect(await screen.findByText("+10 XP")).toBeInTheDocument();
    expect(iniciarPratica).not.toHaveBeenCalled();
    expect(api.contar(ROTA)).toBe(1);
  });

  it("se não der para salvar, guarda o resultado e tenta de novo", async () => {
    const { api, usuario } = await abrirLicao({ [ROTA]: semInternet });
    await responderPerguntas(usuario);
    await usuario.click(botao("Continuar sem câmera"));
    await responderPerguntas(usuario);
    expect(await screen.findByRole("alert")).toHaveTextContent("Seu progresso ainda não foi salvo.");
    api.rotas[ROTA] = salvar();
    await usuario.click(botao("Tentar salvar de novo"));
    expect(await screen.findByText("+10 XP")).toBeInTheDocument();
    const envios = api.chamadas.filter(({ rota }) => rota === ROTA).map(({ corpo }) => corpo);
    expect(envios[1]).toEqual(envios[0]);
  });

  it("sem login, termina a primeira lição sem chamar a API e convida a criar conta", async () => {
    const { api, usuario } = await abrirLicao({ "GET /me": semLogin });
    await responderPerguntas(usuario);
    await usuario.click(botao("Continuar sem câmera"));
    await responderPerguntas(usuario);
    expect(await screen.findByText(/Este resultado não ficou guardado/)).toBeInTheDocument();
    expect(api.contar(ROTA)).toBe(0);
  });

  it("soletra letra por letra", { timeout: 20_000 }, async () => {
    criarApiFalsa({
      "GET /me": comLogin,
      ...ROTAS_DA_TRILHA,
      "GET /me/progress": comProgresso({ licoesConcluidas: LICOES.slice(0, 3).map(({ id }) => id) }),
    });
    const { usuario } = abrirSite("/aprender/palavras");
    await usuario.click(await screen.findByRole("button", { name: "Começar" }));
    await responderPerguntas(usuario);
    await usuario.click(botao("Ligar câmera"));
    act(() => opcoes().aoMudarEtapa("ligada"));

    expect(screen.getByRole("heading", { name: "Soletre OI" })).toBeInTheDocument();
    const vez = () => document.querySelector('[aria-current="step"]')?.textContent;
    expect(vez()).toBe("O");
    mostrar("i"); // fora de ordem
    expect(vez()).toBe("O");
    mostrar("o");
    expect(vez()).toBe("I");
    await usuario.click(botao("Ver o desenho"));
    expect(screen.getByRole("img", { name: "Desenho de como fazer a letra I" })).toBeInTheDocument();
    mostrar("i");
    expect(await screen.findByRole("heading", { name: "Soletre OLÁ" }, { timeout: 3000 })).toBeInTheDocument();
    expect(vez()).toBe("O");
    expect(screen.queryByRole("img", { name: /como fazer/ })).not.toBeInTheDocument();
  });
});

describe("ranking", () => {
  const ranking = (voce: object | null, posicoes: object[] = []) => () =>
    json(200, { ranking: { semanaDesde: "2026-12-21", posicoes, voce } });

  it("exige login", async () => {
    criarApiFalsa({ "GET /me": semLogin });
    abrirSite("/ranking");
    expect(await titulo("Entrar")).toBeInTheDocument();
  });

  it("só entra quem escolhe um apelido, e dá para sair", async () => {
    const api = criarApiFalsa({
      "GET /me": comLogin,
      "GET /ranking": ranking(null, [{ posicao: 1, apelido: "Arara", xp: 50, voce: false }]),
      "PUT /me/ranking": () => erro(409, "NICKNAME_TAKEN", "Este apelido já está em uso"),
      "DELETE /me/ranking": semConteudo,
    });
    const { usuario } = abrirSite("/ranking");
    await titulo("Ranking da semana");
    expect(screen.getByRole("row", { name: "1º Arara 50" })).toBeInTheDocument();
    expect(screen.getByText(/nunca seu nome ou e-mail/)).toBeInTheDocument();

    const campo = screen.getByLabelText("Apelido");
    await usuario.type(campo, "ana@x.com");
    await usuario.click(botao("Entrar no ranking"));
    expect(screen.getByText(/Use só letras, números/)).toBeInTheDocument();
    expect(api.contar("PUT /me/ranking")).toBe(0);

    await usuario.clear(campo);
    await usuario.type(campo, "Arara");
    await usuario.click(botao("Entrar no ranking"));
    expect(await screen.findByText("Este apelido já está em uso")).toBeInTheDocument();

    api.rotas["PUT /me/ranking"] = () => json(200, { apelido: "Coruja" });
    api.rotas["GET /ranking"] = ranking({ apelido: "Coruja", xp: 20, posicao: 2 }, [
      { posicao: 1, apelido: "Arara", xp: 50, voce: false },
      { posicao: 2, apelido: "Coruja", xp: 20, voce: true },
    ]);
    await usuario.clear(campo);
    await usuario.type(campo, "Coruja");
    await usuario.click(botao("Entrar no ranking"));
    expect(await screen.findByText(/está em 2º lugar, com 20 XP/)).toBeInTheDocument();
    expect(screen.getByRole("row", { name: "2º Coruja (você) 20" })).toBeInTheDocument();

    api.rotas["GET /ranking"] = ranking(null);
    await usuario.click(botao("Sair do ranking"));
    expect(await screen.findByRole("heading", { name: "Quer participar?" })).toBeInTheDocument();
    expect(api.contar("DELETE /me/ranking")).toBe(1);
  });
});

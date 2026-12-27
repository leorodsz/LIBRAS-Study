import { act, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { abrirSite } from "../testes/abrirSite";
import {
  ANA,
  comLogin,
  criarApiFalsa,
  json,
  semConteudo,
  semInternet,
  semLogin,
} from "../testes/apiFalsa";
import { ROTAS_DA_TRILHA } from "../testes/trilhaFalsa";

const titulo = (nome: string) => screen.findByRole("heading", { level: 1, name: nome });

async function preencherLogin(usuario: ReturnType<typeof abrirSite>["usuario"]) {
  await usuario.type(screen.getByLabelText("E-mail"), ANA.email);
  await usuario.type(screen.getByLabelText("Senha"), "senha-certa!");
  await usuario.click(screen.getByRole("button", { name: "Entrar" }));
}

describe("rota protegida", () => {
  it("não mostra a conta nem o login enquanto não sabe se há sessão", async () => {
    let responder: (resposta: Response) => void = () => {};
    criarApiFalsa({ "GET /me": () => new Promise((resolver) => (responder = resolver)) });
    const { caminho } = abrirSite("/conta");

    expect(screen.getByText("Verificando seu login...")).toBeInTheDocument();
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    expect(caminho()).toBe("/conta");

    responder(comLogin());
    expect(await titulo("Minha conta")).toBeInTheDocument();
  });

  it("sem login, pede para entrar e depois volta à página pedida", async () => {
    let logado = false;
    criarApiFalsa({
      "GET /me": () => (logado ? comLogin() : semLogin()),
      "POST /auth/login": () => {
        logado = true;
        return json(200, { user: ANA });
      },
    });
    const { usuario, caminho } = abrirSite("/conta");
    await titulo("Entrar");
    expect(screen.queryByText(/login terminou/)).not.toBeInTheDocument();
    await preencherLogin(usuario);

    expect(await titulo("Minha conta")).toBeInTheDocument();
    expect(caminho()).toBe("/conta");
  });

  it("sem resposta da API, não afirma que a pessoa saiu e deixa tentar de novo", async () => {
    const api = criarApiFalsa({ "GET /me": semInternet });
    const { usuario, caminho } = abrirSite("/conta");
    expect(await screen.findByRole("alert")).toHaveTextContent("Não conseguimos falar com");
    expect(caminho()).toBe("/conta");

    api.rotas["GET /me"] = comLogin;
    await usuario.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await titulo("Minha conta")).toBeInTheDocument();
  });

  it("quando a sessão expira no meio do uso, volta ao login com aviso", async () => {
    criarApiFalsa({ "GET /me": comLogin, "PUT /me": semLogin });
    const { usuario } = abrirSite("/conta");
    await titulo("Minha conta");
    await usuario.click(screen.getByRole("button", { name: "Salvar dados" }));

    expect(await titulo("Entrar")).toBeInTheDocument();
    expect(screen.getByText(/Seu login terminou/)).toBeInTheDocument();
    expect(screen.queryByText(ANA.nome)).not.toBeInTheDocument();
  });
});

describe("login e logout", () => {
  it("ignora destino de outro site depois do login", async () => {
    criarApiFalsa({ "GET /me": comLogin, ...ROTAS_DA_TRILHA });
    const { caminho } = abrirSite("/entrar", { voltarPara: "//site-falso.com" });
    await waitFor(() => expect(caminho()).toBe("/aprender"));
  });

  it("explica quando o navegador bloqueia o cookie", async () => {
    criarApiFalsa({
      "GET /me": semLogin,
      "POST /auth/login": () => json(200, { user: ANA }),
    });
    const { usuario } = abrirSite("/entrar");
    await preencherLogin(usuario);
    expect(await screen.findByRole("alert")).toHaveTextContent("bloqueou o cookie de login");
  });

  it("uma verificação antiga não desfaz um login recente", async () => {
    let primeira = true;
    let responderAntiga: (resposta: Response) => void = () => {};
    criarApiFalsa({
      "GET /me": () => {
        if (!primeira) return comLogin();
        primeira = false;
        return new Promise((resolver) => (responderAntiga = resolver));
      },
      "POST /auth/login": () => json(200, { user: ANA }),
      ...ROTAS_DA_TRILHA,
    });
    const { usuario, caminho } = abrirSite("/entrar");
    await preencherLogin(usuario);
    await waitFor(() => expect(caminho()).toBe("/aprender"));

    await act(async () => {
      responderAntiga(semLogin());
      await new Promise((resolver) => setTimeout(resolver, 10));
    });
    expect(screen.getByRole("button", { name: "Sair" })).toBeInTheDocument();
  });

  it("sair leva ao início e confirma", async () => {
    criarApiFalsa({ "GET /me": comLogin, "POST /auth/logout": semConteudo });
    const { usuario, caminho } = abrirSite("/conta");
    await usuario.click(await screen.findByRole("button", { name: "Sair" }));

    expect(await screen.findByText(/Você saiu da sua conta/)).toBeInTheDocument();
    await waitFor(() => expect(caminho()).toBe("/"));
    expect(screen.getByRole("link", { name: "Entrar" })).toBeInTheDocument();
  });

  it("se a API falhar ao sair, avisa que a pessoa continua logada", async () => {
    criarApiFalsa({ "GET /me": comLogin, "POST /auth/logout": semInternet });
    const { usuario } = abrirSite("/conta");
    await usuario.click(await screen.findByRole("button", { name: "Sair" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Você ainda não saiu da conta");
    expect(screen.getByRole("heading", { name: "Minha conta" })).toBeInTheDocument();
  });

  it("nunca guarda nada no navegador", async () => {
    const guardar = vi.spyOn(Storage.prototype, "setItem");
    criarApiFalsa({ "GET /me": comLogin, "POST /auth/login": () => json(200, { user: ANA }) });
    abrirSite("/conta");
    await titulo("Minha conta");
    expect(guardar).not.toHaveBeenCalled();
  });
});

describe("outras abas", () => {
  it("quando o login muda em outra aba, pergunta de novo à API", async () => {
    const canais: { onmessage: (() => void) | null }[] = [];
    vi.stubGlobal(
      "BroadcastChannel",
      class {
        onmessage: (() => void) | null = null;
        constructor() {
          canais.push(this);
        }
        postMessage() {}
        close() {}
      },
    );
    const api = criarApiFalsa({ "GET /me": comLogin });
    abrirSite("/conta");
    await titulo("Minha conta");

    api.rotas["GET /me"] = semLogin;
    canais.at(-1)?.onmessage?.();
    expect(await titulo("Entrar")).toBeInTheDocument();
    expect(screen.queryByText(ANA.email)).not.toBeInTheDocument();
  });
});

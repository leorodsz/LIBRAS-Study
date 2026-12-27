import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { abrirSite } from "../testes/abrirSite";
import {
  ANA,
  comLogin,
  criarApiFalsa,
  erro,
  json,
  semInternet,
  semLogin,
} from "../testes/apiFalsa";

describe("cadastro", () => {
  const abrirCadastro = (registrar: () => Response | Error | Promise<Response>) => {
    const api = criarApiFalsa({ "GET /me": semLogin, "POST /auth/register": registrar });
    return { api, ...abrirSite("/cadastro") };
  };

  async function preencher(usuario: ReturnType<typeof abrirSite>["usuario"], senha = "senha-boa!") {
    await usuario.type(screen.getByLabelText("Nome"), "  Ana ");
    await usuario.type(screen.getByLabelText("E-mail"), ANA.email);
    await usuario.type(screen.getByLabelText("Senha"), senha);
    await usuario.click(screen.getByRole("button", { name: "Criar conta" }));
  }

  it("cadastra, confirma e oferece o login", async () => {
    const { api, usuario } = abrirCadastro(() => json(201, { user: ANA }));
    await preencher(usuario);

    expect(await screen.findByRole("heading", { name: "Conta criada" })).toHaveFocus();
    expect(within(screen.getByRole("main")).getByRole("link", { name: "Entrar" })).toBeVisible();
    expect(api.chamadas.at(-1)?.corpo).toEqual({
      nome: "Ana",
      email: ANA.email,
      password: "senha-boa!",
    });
  });

  it("aponta cada campo com problema, liga o erro ao campo e não chama a API", async () => {
    const { api, usuario } = abrirCadastro(() => json(201, { user: ANA }));
    await usuario.type(screen.getByLabelText("Senha"), "semsimbolo1");
    await usuario.click(screen.getByRole("button", { name: "Criar conta" }));

    expect(screen.getByLabelText("Nome")).toHaveFocus();
    expect(screen.getByLabelText("Nome")).toBeInvalid();
    expect(screen.getByLabelText("Nome")).toHaveAccessibleDescription("Digite seu nome.");
    expect(screen.getByLabelText("E-mail")).toHaveAccessibleDescription("Digite seu e-mail.");
    expect(screen.getByLabelText("Senha")).toHaveAccessibleDescription(/pelo menos um símbolo/);
    expect(api.contar("POST /auth/register")).toBe(0);
  });

  it("409: mostra o conflito no campo de e-mail", async () => {
    const { usuario } = abrirCadastro(() =>
      erro(409, "EMAIL_ALREADY_EXISTS", "E-mail já cadastrado"),
    );
    await preencher(usuario);
    await waitFor(() => expect(screen.getByLabelText("E-mail")).toBeInvalid());
    expect(screen.getByLabelText("E-mail")).toHaveAccessibleDescription("E-mail já cadastrado");
    expect(screen.getByLabelText("E-mail")).toHaveFocus();
  });

  it("429: mostra quanto tempo esperar", async () => {
    const { usuario } = abrirCadastro(() =>
      erro(429, "TOO_MANY_REQUESTS", "Muitas tentativas.", { "Retry-After": "600" }),
    );
    await preencher(usuario);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Muitas tentativas. Você pode tentar de novo em cerca de 10 minutos.",
    );
  });

  it("falha de rede: avisa e mantém o que foi digitado", async () => {
    const { usuario } = abrirCadastro(semInternet);
    await preencher(usuario);
    expect(await screen.findByRole("alert")).toHaveTextContent("Não conseguimos falar com");
    expect(screen.getByLabelText("E-mail")).toHaveValue(ANA.email);
  });

  it("clicar duas vezes envia uma vez só", async () => {
    let responder: (resposta: Response) => void = () => {};
    const { api, usuario } = abrirCadastro(
      () => new Promise<Response>((resolver) => (responder = resolver)),
    );
    await preencher(usuario);
    await usuario.click(screen.getByRole("button", { name: "Criando conta..." }));
    expect(api.contar("POST /auth/register")).toBe(1);
    responder(json(201, { user: ANA }));
    await screen.findByRole("heading", { name: "Conta criada" });
  });

  it("a senha só aparece se a pessoa pedir", async () => {
    const { usuario } = abrirCadastro(() => json(201, { user: ANA }));
    const senha = screen.getByLabelText("Senha");
    expect(senha).toHaveAttribute("type", "password");
    await usuario.click(screen.getByRole("button", { name: "Mostrar senha" }));
    expect(senha).toHaveAttribute("type", "text");
    await usuario.click(screen.getByRole("button", { name: "Ocultar senha" }));
    expect(senha).toHaveAttribute("type", "password");
  });
});

describe("login", () => {
  it("credenciais erradas: mostra a mensagem genérica da API", async () => {
    criarApiFalsa({
      "GET /me": semLogin,
      "POST /auth/login": () => erro(401, "INVALID_CREDENTIALS", "E-mail ou senha incorretos"),
    });
    const { usuario } = abrirSite("/entrar");
    await usuario.type(screen.getByLabelText("E-mail"), ANA.email);
    await usuario.type(screen.getByLabelText("Senha"), "errada{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("E-mail ou senha incorretos");
    expect(screen.queryByText(/login terminou/)).not.toBeInTheDocument();
  });
});

describe("minha conta", () => {
  const abrirConta = async (rotas: Parameters<typeof criarApiFalsa>[0] = {}) => {
    const api = criarApiFalsa({ "GET /me": comLogin, ...rotas });
    const site = abrirSite("/conta");
    await screen.findByRole("heading", { name: "Minha conta" });
    const secao = (nome: string) => within(screen.getByRole("region", { name: nome }));
    return { api, secao, ...site };
  };

  it("trocar só o nome não pede senha e atualiza a tela", async () => {
    const { api, secao, usuario } = await abrirConta({
      "PUT /me": () => json(200, { user: { ...ANA, nome: "Ana Maria" } }),
    });
    const nome = secao("Seus dados").getByLabelText("Nome");
    await usuario.clear(nome);
    await usuario.type(nome, "Ana Maria");
    expect(secao("Seus dados").queryByLabelText("Senha atual")).not.toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Salvar dados" }));

    expect(await screen.findByText(/Seus dados foram salvos/)).toBeInTheDocument();
    expect(screen.getByText("Ana Maria")).toBeInTheDocument();
    expect(api.chamadas.at(-1)?.corpo).toEqual({ nome: "Ana Maria", email: ANA.email });
  });

  it("trocar o e-mail exige a senha atual e mostra senha errada no campo", async () => {
    const { api, secao, usuario } = await abrirConta({
      "PUT /me": () => erro(403, "WRONG_PASSWORD", "Senha atual incorreta"),
    });
    await usuario.type(secao("Seus dados").getByLabelText("E-mail"), ".br");
    await usuario.type(secao("Seus dados").getByLabelText("Senha atual"), "errada");
    await usuario.click(screen.getByRole("button", { name: "Salvar dados" }));

    const senha = secao("Seus dados").getByLabelText("Senha atual");
    await waitFor(() => expect(senha).toBeInvalid());
    expect(senha).toHaveAccessibleDescription(/Senha atual incorreta/);
    expect(api.chamadas.at(-1)?.corpo).toEqual({
      nome: ANA.nome,
      email: "ana@exemplo.com.br",
      currentPassword: "errada",
    });
  });

  it("troca a senha e limpa os campos", async () => {
    const { api, secao, usuario } = await abrirConta({
      "PUT /me/password": () => json(200, { message: "ok" }),
    });
    const trocar = secao("Trocar senha");
    await usuario.type(trocar.getByLabelText("Senha atual"), "antiga!1");
    await usuario.type(trocar.getByLabelText("Nova senha"), "nova-senha!");
    await usuario.click(trocar.getByRole("button", { name: "Trocar senha" }));

    expect(await screen.findByText(/Senha trocada/)).toBeInTheDocument();
    expect(api.chamadas.at(-1)?.corpo).toEqual({
      currentPassword: "antiga!1",
      newPassword: "nova-senha!",
    });
    expect(trocar.getByLabelText("Senha atual")).toHaveValue("");
    expect(trocar.getByLabelText("Nova senha")).toHaveValue("");
  });

  it("excluir a conta pede confirmação com senha e leva ao início", async () => {
    const { api, usuario, caminho, secao } = await abrirConta({
      "DELETE /me": () => json(200, { message: "ok" }),
    });
    await usuario.click(screen.getByRole("button", { name: "Quero excluir minha conta" }));
    expect(api.contar("DELETE /me")).toBe(0);
    expect(secao("Excluir conta").getByLabelText("Senha atual")).toHaveFocus();
    await usuario.type(secao("Excluir conta").getByLabelText("Senha atual"), "minha-senha!");
    await usuario.click(screen.getByRole("button", { name: "Excluir para sempre" }));

    expect(await screen.findByText(/Sua conta foi excluída/)).toBeInTheDocument();
    await waitFor(() => expect(caminho()).toBe("/"));
    expect(api.chamadas.at(-1)).toMatchObject({
      rota: "DELETE /me",
      corpo: { currentPassword: "minha-senha!" },
    });
  });

  it("cancelar a exclusão não envia nada e devolve o foco", async () => {
    const { api, usuario } = await abrirConta();
    await usuario.click(screen.getByRole("button", { name: "Quero excluir minha conta" }));
    await usuario.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.getByRole("button", { name: "Quero excluir minha conta" })).toHaveFocus();
    expect(api.contar("DELETE /me")).toBe(0);
  });
});

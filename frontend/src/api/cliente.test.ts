import { afterEach, describe, expect, it, vi } from "vitest";
import { criarApiFalsa, erro, json, semConteudo, semInternet } from "../testes/apiFalsa";
import { registrarPerdaDeSessao, requisitar } from "./cliente";
import { ErroApi } from "./erros";

async function capturarErro(promessa: Promise<unknown>): Promise<ErroApi> {
  const resultado = await promessa.then(
    () => null,
    (falha: unknown) => falha,
  );
  expect(resultado).toBeInstanceOf(ErroApi);
  return resultado as ErroApi;
}

/** fetch que só termina quando é cancelado, como uma rede travada. */
function redeTravada() {
  vi.stubGlobal(
    "fetch",
    (_url: string, { signal }: RequestInit) =>
      new Promise((_resolver, rejeitar) => {
        signal?.addEventListener("abort", () => rejeitar(new DOMException("", "AbortError")));
      }),
  );
}

describe("requisitar", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("envia JSON com o cookie de sessão e sem cache", async () => {
    const api = criarApiFalsa({ "POST /auth/login": () => json(200, {}) });
    await requisitar("POST", "/auth/login", { corpo: { email: "a@b.c" } });
    expect(api.chamadas[0]).toMatchObject({
      corpo: { email: "a@b.c" },
      opcoes: {
        credentials: "include",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
      },
    });
  });

  it("usa o endereço de VITE_API_URL", async () => {
    vi.stubEnv("VITE_API_URL", "https://api.exemplo.com");
    vi.resetModules();
    const { requisitar: requisitarComOutraUrl } = await import("./cliente");
    const buscar = vi.fn().mockResolvedValue(semConteudo());
    vi.stubGlobal("fetch", buscar);
    await requisitarComOutraUrl("GET", "/me");
    expect(buscar).toHaveBeenCalledWith("https://api.exemplo.com/me", expect.anything());
  });

  it("aceita resposta 204 sem corpo", async () => {
    criarApiFalsa({ "POST /auth/logout": semConteudo });
    await expect(requisitar("POST", "/auth/logout")).resolves.toBeUndefined();
  });

  it("converte o erro da API em ErroApi", async () => {
    criarApiFalsa({ "PUT /me": () => erro(409, "EMAIL_ALREADY_EXISTS", "E-mail já cadastrado") });
    const falha = await capturarErro(requisitar("PUT", "/me"));
    expect(falha).toMatchObject({
      codigo: "EMAIL_ALREADY_EXISTS",
      message: "E-mail já cadastrado",
      status: 409,
    });
  });

  it.each([
    ["900", "Aguarde. Você pode tentar de novo em cerca de 15 minutos."],
    ["30", "Aguarde. Você pode tentar de novo em cerca de 1 minuto."],
    [null, "Aguarde."],
    ["Wed, 21 Oct 2026 07:28:00 GMT", "Aguarde."],
  ])("429 com Retry-After %j", async (espera, mensagem) => {
    const headers: Record<string, string> = espera ? { "Retry-After": espera } : {};
    criarApiFalsa({ "GET /me": () => erro(429, "TOO_MANY_REQUESTS", "Aguarde.", headers) });
    const falha = await capturarErro(requisitar("GET", "/me"));
    expect(falha.message).toBe(mensagem);
  });

  it.each([
    [502, "Bad Gateway", "SERVIDOR_INDISPONIVEL"],
    [500, "", "SERVIDOR_INDISPONIVEL"],
    [405, "Method Not Allowed", "RESPOSTA_INESPERADA"],
    [404, "<html>não existe</html>", "RESPOSTA_INESPERADA"],
    [400, '{"error":"texto"}', "RESPOSTA_INESPERADA"],
    [400, '{"error":{"code":"CODIGO_NOVO","message":"x"}}', "RESPOSTA_INESPERADA"],
  ])("trata %i fora do formato da API (%j)", async (status, corpo, codigo) => {
    criarApiFalsa({ "GET /me": () => new Response(corpo, { status }) });
    expect(await capturarErro(requisitar("GET", "/me"))).toMatchObject({ codigo, status });
  });

  it("recusa 200 com conteúdo inesperado, como o HTML do próprio site", async () => {
    criarApiFalsa({ "GET /me": () => new Response("<!doctype html>", { status: 200 }) });
    const ler = () => {
      throw new Error("formato errado");
    };
    const falha = await capturarErro(requisitar("GET", "/me", { ler }));
    expect(falha.codigo).toBe("RESPOSTA_INESPERADA");
  });

  it("avisa quando não há conexão", async () => {
    criarApiFalsa({ "GET /me": semInternet });
    expect((await capturarErro(requisitar("GET", "/me"))).codigo).toBe("SEM_CONEXAO");
  });

  it("desiste depois do tempo limite", async () => {
    redeTravada();
    const falha = await capturarErro(requisitar("GET", "/me", { tempoLimiteMs: 5 }));
    expect(falha.codigo).toBe("TEMPO_ESGOTADO");
  });

  it("pode ser cancelada", async () => {
    redeTravada();
    const controlador = new AbortController();
    const pedido = capturarErro(requisitar("GET", "/me", { sinal: controlador.signal }));
    controlador.abort();
    expect((await pedido).codigo).toBe("CANCELADA");
  });

  it("avisa a sessão só quando o 401 é de login perdido", async () => {
    const aoPerder = vi.fn();
    const cancelar = registrarPerdaDeSessao(aoPerder);
    const api = criarApiFalsa({
      "GET /me": () => erro(401, "INVALID_CREDENTIALS", "E-mail ou senha incorretos"),
    });
    await capturarErro(requisitar("GET", "/me"));
    expect(aoPerder).not.toHaveBeenCalled();

    api.rotas["GET /me"] = () => erro(401, "UNAUTHORIZED", "Faça login");
    await capturarErro(requisitar("GET", "/me"));
    expect(aoPerder).toHaveBeenCalledOnce();

    cancelar();
    await capturarErro(requisitar("GET", "/me"));
    expect(aoPerder).toHaveBeenCalledOnce();
  });
});

import { act, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FalhaNaPratica } from "../pratica/camera";
import { iniciarPratica, type OpcoesDaPratica } from "../pratica/iniciarPratica";
import type { IdDoSinal } from "../pratica/reconhecimento/sinais";
import { abrirSite } from "../testes/abrirSite";
import { criarApiFalsa, semLogin } from "../testes/apiFalsa";
import { maoSintetica } from "../testes/maoSintetica";

vi.mock("../pratica/iniciarPratica", () => ({ iniciarPratica: vi.fn() }));

const parar = vi.fn();
const opcoes = (): OpcoesDaPratica => vi.mocked(iniciarPratica).mock.lastCall![0];
const PONTOS = maoSintetica({
  dedos: { polegar: 170, indicador: 20, medio: 20, anelar: 20, minimo: 20 },
});

function mostrarMao(sinal: IdDoSinal | null, vezes = 4) {
  act(() => {
    for (let i = 0; i < vezes; i++) opcoes().aoLer({ pontos: PONTOS, sinal });
  });
}

async function abrirPratica() {
  criarApiFalsa({ "GET /me": semLogin });
  const site = abrirSite("/praticar");
  await screen.findByRole("link", { name: "Entrar" });
  return site;
}

async function ligarCamera() {
  const site = await abrirPratica();
  await site.usuario.click(screen.getByRole("button", { name: "Ligar câmera" }));
  act(() => opcoes().aoMudarEtapa("ligada"));
  return site;
}

describe("prática", () => {
  beforeEach(() => void vi.mocked(iniciarPratica).mockReturnValue(parar));

  it("abre sem login, avisa que é experimental e não liga a câmera sozinha", async () => {
    await abrirPratica();
    expect(screen.getByRole("heading", { level: 1, name: "Praticar" })).toBeInTheDocument();
    expect(screen.getByText(/6 letras \(A, C, E, I, L, O\)/)).toBeInTheDocument();
    expect(screen.getByText(/não foram revisados por pessoas fluentes/)).toBeInTheDocument();
    expect(screen.getByText(/não é enviada nem gravada/)).toBeInTheDocument();
    expect(iniciarPratica).not.toHaveBeenCalled();
  });

  it("dá retorno em texto para cada situação", async () => {
    await ligarCamera();
    const retorno = screen.getByRole("status");
    expect(retorno).toHaveTextContent("Nenhuma mão na imagem");
    mostrarMao(null);
    expect(retorno).toHaveTextContent("Mão encontrada, mas o sinal ainda não");
    mostrarMao("c");
    expect(retorno).toHaveTextContent("Parece a letra C");
    expect(retorno).toHaveTextContent("Você está treinando a letra A");
    mostrarMao("a");
    expect(retorno).toHaveTextContent("Isso! Parece a letra A");
  });

  it("diz qual dedo corrigir e atualiza a dica ao trocar de sinal", async () => {
    const { usuario } = await ligarCamera();
    const retorno = screen.getByRole("status");
    await usuario.click(screen.getByRole("radio", { name: "L" }));
    mostrarMao("a");
    expect(retorno).toHaveTextContent("Você está treinando a letra L. Estique o indicador.");

    await usuario.click(screen.getByRole("radio", { name: "I" }));
    expect(retorno).not.toHaveTextContent("Estique o indicador"); // dica da letra anterior
    mostrarMao("a");
    expect(retorno).toHaveTextContent(/Dobre o polegar|Estique o mínimo/);
  });

  it("abre no sinal pedido pela trilha e ignora um sinal que não existe", () => {
    criarApiFalsa({ "GET /me": semLogin });
    const { unmount } = abrirSite("/praticar?sinal=l");
    expect(screen.getByRole("radio", { name: "L" })).toBeChecked();
    unmount();
    abrirSite("/praticar?sinal=nao-existe");
    expect(screen.getByRole("radio", { name: "A" })).toBeChecked();
  });

  it("não muda o texto por uma leitura isolada", async () => {
    await ligarCamera();
    mostrarMao("a");
    mostrarMao("e", 1);
    expect(screen.getByRole("status")).toHaveTextContent("Isso! Parece a letra A");
  });

  it("troca o sinal treinado pelo botão e pela lista", async () => {
    const { usuario } = await abrirPratica();
    await usuario.click(screen.getByRole("button", { name: "Próximo sinal" }));
    expect(screen.getByRole("radio", { name: "C" })).toBeChecked();
    await usuario.click(screen.getByRole("radio", { name: "De boa" }));
    expect(screen.getByRole("heading", { name: "Gesto De boa" })).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Próximo sinal" }));
    expect(screen.getByRole("radio", { name: "A" })).toBeChecked();
  });

  it.each([
    ["PERMISSAO_NEGADA", "A câmera está bloqueada para este site"],
    ["CAMERA_AUSENTE", "Não encontramos uma câmera"],
    ["CAMERA_EM_USO", "Outro programa pode estar usando a câmera"],
    ["SEM_SUPORTE", "Este navegador não consegue usar a câmera"],
    ["RECONHECIMENTO_INDISPONIVEL", "O reconhecimento não carregou"],
  ] as const)("%s: explica o problema e deixa tentar de novo", async (codigo, texto) => {
    const { usuario } = await ligarCamera();
    act(() => opcoes().aoFalhar(new FalhaNaPratica(codigo)));
    expect(screen.getByRole("alert")).toHaveTextContent(texto);
    await usuario.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(iniciarPratica).toHaveBeenCalledTimes(2);
  });

  it("desliga a câmera pelo botão e ao sair da tela", async () => {
    const { usuario } = await ligarCamera();
    await usuario.click(screen.getByRole("button", { name: "Desligar câmera" }));
    expect(parar).toHaveBeenCalledOnce();

    await usuario.click(screen.getByRole("button", { name: "Ligar câmera" }));
    await usuario.click(screen.getByRole("link", { name: "Entrar" }));
    expect(await screen.findByRole("heading", { name: "Entrar" })).toBeInTheDocument();
    expect(parar).toHaveBeenCalledTimes(2);
  });
});

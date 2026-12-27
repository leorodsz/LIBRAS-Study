import { beforeEach, describe, expect, it, vi } from "vitest";
import { maoSintetica } from "../../testes/maoSintetica";
import { criarReconhecedorMediaPipe } from "./mediapipe";

const detector = vi.hoisted(() => ({ detectForVideo: vi.fn(), close: vi.fn() }));
const criar = vi.hoisted(() => vi.fn());
vi.mock("@mediapipe/tasks-vision", () => ({ HandLandmarker: { createFromOptions: criar } }));

const video = { videoWidth: 640, videoHeight: 480 } as HTMLVideoElement;
const sinal = () => new AbortController().signal;

function servirModelo(resposta: Response) {
  const buscar = vi.fn().mockResolvedValue(resposta);
  vi.stubGlobal("fetch", buscar);
  return buscar;
}

describe("reconhecedor do MediaPipe", () => {
  beforeEach(() => criar.mockResolvedValue(detector));

  it("carrega modelo e WebAssembly só deste site", async () => {
    const buscar = servirModelo(new Response(new Uint8Array([1, 2, 3])));
    await criarReconhecedorMediaPipe(sinal());
    expect(buscar).toHaveBeenCalledWith("/modelos/hand_landmarker.task", expect.anything());
    const [arquivos] = criar.mock.calls[0] as [Record<string, string>];
    for (const endereco of Object.values(arquivos)) expect(endereco).toMatch(/^\/(?!\/)/);
  });

  it("converte os pontos para a escala da largura e classifica", async () => {
    servirModelo(new Response(new Uint8Array([1])));
    const L = maoSintetica({
      dedos: { polegar: 170, indicador: 170, medio: 20, anelar: 20, minimo: 20 },
    });
    // O MediaPipe devolve y como fração da ALTURA.
    const normalizados = L.map((ponto) => ({ ...ponto, y: ponto.y / (480 / 640) }));
    detector.detectForVideo.mockReturnValue({ landmarks: [normalizados] });

    const leitura = (await criarReconhecedorMediaPipe(sinal())).analisar(video, 10);
    expect(leitura.sinal).toBe("l");
    expect(leitura.pontos?.[8]?.y).toBeCloseTo(L[8]!.y);
  });

  it("informa quando não há mão e libera o detector", async () => {
    servirModelo(new Response(new Uint8Array([1])));
    detector.detectForVideo.mockReturnValue({ landmarks: [] });
    const reconhecedor = await criarReconhecedorMediaPipe(sinal());
    expect(reconhecedor.analisar(video, 10)).toEqual({ pontos: null, sinal: null });
    reconhecedor.liberar();
    expect(detector.close).toHaveBeenCalledOnce();
  });

  it.each([
    ["404", new Response("", { status: 404 })],
    ["HTML do site", new Response("<!doctype html>", { headers: { "Content-Type": "text/html" } })],
  ])("falha com clareza se o modelo não foi publicado (%s)", async (_caso, resposta) => {
    servirModelo(resposta);
    await expect(criarReconhecedorMediaPipe(sinal())).rejects.toThrow(/modelo.*não encontrado/);
  });
});

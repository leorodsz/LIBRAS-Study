import { beforeEach, describe, expect, it, vi } from "vitest";
import { FalhaNaPratica, abrirCamera } from "./camera";
import { iniciarPratica } from "./iniciarPratica";
import { criarReconhecedor } from "./reconhecimento";
import type { Reconhecedor } from "./reconhecimento/tipos";

vi.mock("./reconhecimento", () => ({ criarReconhecedor: vi.fn() }));
vi.mock("./camera", async (original) => ({
  ...(await original<typeof import("./camera")>()),
  abrirCamera: vi.fn(),
}));

const LEITURA = { pontos: null, sinal: null };

function criarFluxo() {
  const faixa = Object.assign(new EventTarget(), { stop: vi.fn() });
  const fluxo = { getTracks: () => [faixa], getVideoTracks: () => [faixa] };
  return { faixa, fluxo: fluxo as unknown as MediaStream };
}

function criarVideo() {
  const video = {
    srcObject: null as unknown,
    currentTime: 0,
    readyState: 4,
    videoWidth: 640,
    play: vi.fn().mockResolvedValue(undefined),
  };
  return video as typeof video & HTMLVideoElement;
}

/** requestAnimationFrame controlado: cada avancar() roda um quadro. */
function controlarQuadros(video: { currentTime: number }) {
  const fila = new Map<number, FrameRequestCallback>();
  let proximoId = 1;
  let agora = 0;
  vi.stubGlobal("requestAnimationFrame", (funcao: FrameRequestCallback) => {
    fila.set(proximoId, funcao);
    return proximoId++;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => fila.delete(id));
  return {
    pendentes: () => fila.size,
    avancar(ms = 100) {
      agora += ms;
      video.currentTime += ms / 1000;
      const funcoes = [...fila.values()];
      fila.clear();
      for (const funcao of funcoes) funcao(agora);
    },
  };
}

function preparar() {
  const video = criarVideo();
  const quadros = controlarQuadros(video);
  const avisos = { aoMudarEtapa: vi.fn(), aoLer: vi.fn(), aoFalhar: vi.fn() };
  const { faixa, fluxo } = criarFluxo();
  const reconhecedor = { analisar: vi.fn().mockReturnValue(LEITURA), liberar: vi.fn() };
  vi.mocked(abrirCamera).mockResolvedValue(fluxo);
  vi.mocked(criarReconhecedor).mockResolvedValue(reconhecedor);
  return { video, quadros, avisos, faixa, fluxo, reconhecedor };
}

describe("iniciarPratica", () => {
  // Em desenvolvimento a causa técnica vai para o console; aqui só atrapalha.
  beforeEach(() => void vi.spyOn(console, "warn").mockImplementation(() => {}));

  it("liga, analisa os quadros e desliga tudo", async () => {
    const { video, quadros, avisos, faixa, reconhecedor } = preparar();
    const parar = iniciarPratica({ video, ...avisos });
    await vi.waitFor(() => expect(avisos.aoMudarEtapa).toHaveBeenLastCalledWith("ligada"));

    quadros.avancar();
    quadros.avancar();
    expect(avisos.aoLer).toHaveBeenCalledTimes(2);

    parar();
    expect(faixa.stop).toHaveBeenCalled();
    expect(reconhecedor.liberar).toHaveBeenCalledOnce();
    expect(video.srcObject).toBeNull();
    expect(quadros.pendentes()).toBe(0);

    parar(); // chamar de novo não pode dar erro nem liberar duas vezes
    expect(reconhecedor.liberar).toHaveBeenCalledOnce();
  });

  it("não analisa a mesma imagem de novo nem mais rápido que o limite", async () => {
    const { video, quadros, avisos } = preparar();
    iniciarPratica({ video, ...avisos });
    await vi.waitFor(() => expect(quadros.pendentes()).toBe(1));
    for (let i = 0; i < 10; i++) quadros.avancar(16); // 160 ms de tela a 60 Hz
    expect(avisos.aoLer.mock.calls.length).toBeLessThanOrEqual(2);
  });

  it("se a pessoa sair antes de permitir a câmera, a câmera é desligada ao abrir", async () => {
    const { video, avisos, faixa, fluxo } = preparar();
    let permitir: (fluxo: MediaStream) => void = () => {};
    vi.mocked(abrirCamera).mockReturnValue(new Promise((resolver) => (permitir = resolver)));
    const parar = iniciarPratica({ video, ...avisos });
    parar();
    permitir(fluxo);

    await vi.waitFor(() => expect(faixa.stop).toHaveBeenCalledOnce());
    expect(video.srcObject).toBeNull();
    expect(criarReconhecedor).not.toHaveBeenCalled();
    expect(avisos.aoFalhar).not.toHaveBeenCalled();
  });

  it("se a pessoa sair durante o carregamento, o reconhecedor é liberado", async () => {
    const { video, quadros, avisos, faixa, reconhecedor } = preparar();
    let terminar: (reconhecedor: Reconhecedor) => void = () => {};
    vi.mocked(criarReconhecedor).mockReturnValue(new Promise((resolver) => (terminar = resolver)));
    const parar = iniciarPratica({ video, ...avisos });
    await vi.waitFor(() => expect(criarReconhecedor).toHaveBeenCalled());
    const sinal = vi.mocked(criarReconhecedor).mock.calls[0]![0];
    parar();
    expect(sinal.aborted).toBe(true);
    terminar(reconhecedor);

    await vi.waitFor(() => expect(reconhecedor.liberar).toHaveBeenCalledOnce());
    expect(faixa.stop).toHaveBeenCalled();
    expect(quadros.pendentes()).toBe(0);
  });

  it("permissão negada: informa e não baixa o modelo", async () => {
    const { video, avisos } = preparar();
    vi.mocked(abrirCamera).mockRejectedValue(new FalhaNaPratica("PERMISSAO_NEGADA"));
    iniciarPratica({ video, ...avisos });
    await vi.waitFor(() => expect(avisos.aoFalhar).toHaveBeenCalledOnce());
    expect(avisos.aoFalhar.mock.calls[0]![0]).toMatchObject({ codigo: "PERMISSAO_NEGADA" });
    expect(criarReconhecedor).not.toHaveBeenCalled();
  });

  it("modelo indisponível: informa e desliga a câmera", async () => {
    const { video, avisos, faixa } = preparar();
    vi.mocked(criarReconhecedor).mockRejectedValue(new Error("404"));
    iniciarPratica({ video, ...avisos });
    await vi.waitFor(() => expect(avisos.aoFalhar).toHaveBeenCalledOnce());
    expect(avisos.aoFalhar.mock.calls[0]![0]).toMatchObject({
      codigo: "RECONHECIMENTO_INDISPONIVEL",
    });
    expect(faixa.stop).toHaveBeenCalled();
  });

  it("câmera desconectada no meio do uso: informa e libera o reconhecedor", async () => {
    const { video, quadros, avisos, faixa, reconhecedor } = preparar();
    iniciarPratica({ video, ...avisos });
    await vi.waitFor(() => expect(quadros.pendentes()).toBe(1));
    faixa.dispatchEvent(new Event("ended"));
    expect(avisos.aoFalhar.mock.calls[0]![0]).toMatchObject({ codigo: "CAMERA_INTERROMPIDA" });
    expect(reconhecedor.liberar).toHaveBeenCalledOnce();
    expect(quadros.pendentes()).toBe(0);
  });
});

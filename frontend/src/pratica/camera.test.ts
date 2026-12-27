import { afterEach, describe, expect, it, vi } from "vitest";
import { abrirCamera, fecharCamera } from "./camera";

function simularDispositivos(getUserMedia: unknown) {
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: getUserMedia ? { getUserMedia } : undefined,
  });
}

describe("abrirCamera", () => {
  afterEach(() => simularDispositivos(undefined));

  it("pede só vídeo, nunca o microfone", async () => {
    const getUserMedia = vi.fn().mockResolvedValue({});
    simularDispositivos(getUserMedia);
    await abrirCamera();
    expect(getUserMedia).toHaveBeenCalledWith(expect.objectContaining({ audio: false }));
  });

  it.each([
    ["NotAllowedError", "PERMISSAO_NEGADA"],
    ["NotFoundError", "CAMERA_AUSENTE"],
    ["OverconstrainedError", "CAMERA_AUSENTE"],
    ["NotReadableError", "CAMERA_EM_USO"],
    ["OutroErro", "FALHA_DESCONHECIDA"],
  ])("traduz %s para %s", async (nome, codigo) => {
    simularDispositivos(vi.fn().mockRejectedValue(new DOMException("", nome)));
    await expect(abrirCamera()).rejects.toMatchObject({ codigo });
  });

  it("avisa quando o navegador não tem acesso à câmera", async () => {
    simularDispositivos(undefined);
    await expect(abrirCamera()).rejects.toMatchObject({ codigo: "SEM_SUPORTE" });
  });

  it("fecharCamera para todas as faixas", () => {
    const faixas = [{ stop: vi.fn() }, { stop: vi.fn() }];
    fecharCamera({ getTracks: () => faixas } as unknown as MediaStream);
    for (const faixa of faixas) expect(faixa.stop).toHaveBeenCalledOnce();
  });
});

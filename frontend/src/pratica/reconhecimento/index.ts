import type { Reconhecedor } from "./tipos";

export type CriarReconhecedor = (sinal: AbortSignal) => Promise<Reconhecedor>;

/**
 * Único ponto que escolhe a tecnologia de reconhecimento. O import() faz o
 * navegador baixar o MediaPipe só quando a pessoa liga a câmera.
 */
export const criarReconhecedor: CriarReconhecedor = async (sinal) => {
  const { criarReconhecedorMediaPipe } = await import("./mediapipe");
  return criarReconhecedorMediaPipe(sinal);
};

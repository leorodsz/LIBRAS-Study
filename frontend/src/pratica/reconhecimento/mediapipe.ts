import { HandLandmarker } from "@mediapipe/tasks-vision";
// O ?url faz o Vite publicar estes arquivos junto com o site. Sem isso, o
// MediaPipe os buscaria num servidor de terceiros.
import carregadorWasm from "@mediapipe/tasks-vision/vision_wasm_internal.js?url";
import binarioWasm from "@mediapipe/tasks-vision/vision_wasm_internal.wasm?url";
import { classificar } from "./classificar";
import type { Reconhecedor } from "./tipos";

const URL_DO_MODELO = "/modelos/hand_landmarker.task";

/**
 * MediaPipe encontra os 21 pontos da mão; as nossas regras dizem qual é o sinal.
 * Tudo acontece neste computador: nem imagem nem pontos são enviados.
 *
 * A versão do pacote está fixa em 0.10.35 de propósito: a partir da 1.0 ele
 * envia métricas de uso ao Google (há um teste que impede atualizar sem querer).
 */
export async function criarReconhecedorMediaPipe(sinal: AbortSignal): Promise<Reconhecedor> {
  const modelo = await baixarModelo(sinal);
  const detector = await HandLandmarker.createFromOptions(
    { wasmLoaderPath: carregadorWasm, wasmBinaryPath: binarioWasm },
    {
      baseOptions: { modelAssetBuffer: modelo, delegate: "CPU" },
      runningMode: "VIDEO",
      numHands: 1,
    },
  );

  return {
    analisar(video, instanteMs) {
      const mao = detector.detectForVideo(video, instanteMs).landmarks[0];
      if (!mao) return { pontos: null, sinal: null };
      // O MediaPipe mede y pela altura da imagem; convertemos para a largura.
      const proporcao = video.videoHeight / video.videoWidth;
      const pontos = mao.map(({ x, y, z }) => ({ x, y: y * proporcao, z }));
      return { pontos, sinal: classificar(pontos) };
    },
    liberar: () => detector.close(),
  };
}

async function baixarModelo(sinal: AbortSignal): Promise<Uint8Array> {
  const resposta = await fetch(URL_DO_MODELO, { signal: sinal });
  // Em hospedagem de página única, um arquivo que não existe pode voltar como
  // "200 OK" com o HTML do site. Daí a segunda verificação.
  const ehHtml = resposta.headers.get("Content-Type")?.includes("text/html") ?? false;
  if (!resposta.ok || ehHtml) {
    throw new Error("modelo de reconhecimento não encontrado (rode `npm run modelo`)");
  }
  return new Uint8Array(await resposta.arrayBuffer());
}

import type { Ponto } from "./reconhecimento/tipos";

const DEDOS = [
  [0, 1, 2, 3, 4],
  [0, 5, 6, 7, 8],
  [0, 9, 10, 11, 12],
  [0, 13, 14, 15, 16],
  [0, 17, 18, 19, 20],
];

/** Desenha os pontos encontrados por cima do vídeo (null só limpa). */
export function desenharMao(canvas: HTMLCanvasElement, pontos: readonly Ponto[] | null): void {
  const contexto = canvas.getContext("2d");
  if (!contexto) return;
  const { width: largura, height: altura } = canvas;
  contexto.clearRect(0, 0, largura, altura);
  if (!pontos) return;

  contexto.lineWidth = largura / 160;
  contexto.lineCap = "round";
  contexto.lineJoin = "round";
  contexto.strokeStyle = "#ffcd55";
  for (const dedo of DEDOS) {
    contexto.beginPath();
    for (const indice of dedo) {
      const { x, y } = pontos[indice]!;
      contexto.lineTo(x * largura, y * largura);
    }
    contexto.stroke();
  }
  contexto.fillStyle = "#ffffff";
  for (const { x, y } of pontos) {
    contexto.beginPath();
    contexto.arc(x * largura, y * largura, largura / 130, 0, 2 * Math.PI);
    contexto.fill();
  }
}

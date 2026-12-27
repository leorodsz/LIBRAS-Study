import type { IdDoSinal } from "./sinais";

/**
 * Um dos 21 pontos da mão. A origem é o canto superior esquerdo da imagem e z é
 * a profundidade. Os três usam a LARGURA da imagem como unidade (x = 1 é a borda
 * direita), para que ângulos e distâncias não saiam distorcidos.
 */
export interface Ponto {
  x: number;
  y: number;
  z: number;
}

/** Resultado de analisar uma imagem da câmera. */
export interface Leitura {
  /** null quando não há mão na imagem. */
  pontos: readonly Ponto[] | null;
  /** null quando nenhum sinal conhecido combina com a mão. */
  sinal: IdDoSinal | null;
}

/**
 * Tudo que as telas sabem sobre reconhecimento. Para trocar de tecnologia (ex.:
 * um classificador treinado, LBS-024), basta criar outro objeto com este formato
 * e devolvê-lo em `criarReconhecedor` (reconhecimento/index.ts).
 */
export interface Reconhecedor {
  analisar: (video: HTMLVideoElement, instanteMs: number) => Leitura;
  /** Libera a memória. Depois disso o reconhecedor não pode mais ser usado. */
  liberar: () => void;
}

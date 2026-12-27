import type { Ponto } from "./tipos";

export const PONTOS_POR_MAO = 21;

export type Dedo = "polegar" | "indicador" | "medio" | "anelar" | "minimo";
export type Curva = "esticado" | "meioDobrado" | "dobrado";

/** O que as regras precisam saber sobre a mão. */
export interface FormaDaMao {
  dedos: Record<Dedo, Curva>;
  /** A mão aponta para cima (com até 45° de inclinação). */
  emPe: boolean;
  /** Distância entre as pontas do polegar e do indicador; 1 = tamanho da palma. */
  aberturaDasPontas: number;
}

// Numeração dos pontos no MediaPipe: 0 é o pulso e cada dedo tem 4 pontos, da
// base até a ponta (polegar 1-4, indicador 5-8, médio 9-12, anelar 13-16,
// mínimo 17-20).
const PULSO = 0;
const BASE_DO_MEDIO = 9;
const PONTA_DO_POLEGAR = 4;
const PONTA_DO_INDICADOR = 8;

/** Três pontos por dedo: o ângulo no do meio diz o quanto ele está dobrado. */
const ARTICULACOES: Record<Dedo, readonly [number, number, number]> = {
  polegar: [1, 3, 4],
  indicador: [PULSO, 6, 8],
  medio: [PULSO, 10, 12],
  anelar: [PULSO, 14, 16],
  minimo: [PULSO, 18, 20],
};

// Dedo reto forma perto de 180°; totalmente fechado, perto de 0°. Os limites são
// os mesmos do fingerpose, a biblioteca que o app antigo usava.
const MINIMO_ESTICADO = 130;
const MINIMO_MEIO_DOBRADO = 60;

export function medirForma(pontos: readonly Ponto[]): FormaDaMao {
  if (pontos.length !== PONTOS_POR_MAO) {
    throw new Error(`esperava ${PONTOS_POR_MAO} pontos, recebeu ${pontos.length}`);
  }
  const ponto = (indice: number) => pontos[indice]!;
  const curva = (dedo: Dedo): Curva => {
    const [inicio, meio, fim] = ARTICULACOES[dedo];
    const angulo = anguloEmGraus(ponto(inicio), ponto(meio), ponto(fim));
    if (angulo >= MINIMO_ESTICADO) return "esticado";
    return angulo >= MINIMO_MEIO_DOBRADO ? "meioDobrado" : "dobrado";
  };

  const pulso = ponto(PULSO);
  const baseDoMedio = ponto(BASE_DO_MEDIO);
  // O y da imagem cresce para baixo: em pé, os dedos têm y menor que o pulso.
  const subida = pulso.y - baseDoMedio.y;
  const desvioLateral = Math.abs(pulso.x - baseDoMedio.x);

  return {
    dedos: {
      polegar: curva("polegar"),
      indicador: curva("indicador"),
      medio: curva("medio"),
      anelar: curva("anelar"),
      minimo: curva("minimo"),
    },
    emPe: subida > 0 && subida >= desvioLateral,
    aberturaDasPontas:
      distancia(ponto(PONTA_DO_POLEGAR), ponto(PONTA_DO_INDICADOR)) /
      distancia(pulso, baseDoMedio),
  };
}

/** Ângulo formado em `meio` pelos segmentos que vão até `a` e `b`. */
function anguloEmGraus(a: Ponto, meio: Ponto, b: Ponto): number {
  const escalar =
    (a.x - meio.x) * (b.x - meio.x) +
    (a.y - meio.y) * (b.y - meio.y) +
    (a.z - meio.z) * (b.z - meio.z);
  const cosseno = escalar / (distancia(a, meio) * distancia(b, meio));
  // O arredondamento do computador pode passar um pouco de 1 ou -1.
  return (Math.acos(Math.min(1, Math.max(-1, cosseno))) * 180) / Math.PI;
}

function distancia(a: Ponto, b: Ponto): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

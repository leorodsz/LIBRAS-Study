import type { Dedo } from "../pratica/reconhecimento/formaDaMao";
import type { Ponto } from "../pratica/reconhecimento/tipos";

interface Opcoes {
  /** Ângulo de cada dedo em graus: 180 é reto, 0 é totalmente fechado. */
  dedos: Record<Dedo, number>;
  /** Distância entre as pontas do polegar e do indicador; 1 = tamanho da palma. */
  abertura?: number;
  /** Rotação da mão em graus. 0 é em pé. */
  rotacao?: number;
  /** Troca mão direita por esquerda. */
  espelhada?: boolean;
}

const PALMA = 0.25;
const PULSO: Ponto = { x: 0.5, y: 0.7, z: 0 };

/** Cria 21 pontos com a geometria pedida, para testar as regras sem câmera. */
export function maoSintetica(opcoes: Opcoes): Ponto[] {
  const { dedos, abertura = 1, rotacao = 0, espelhada = false } = opcoes;
  const pontos: Ponto[] = Array.from({ length: 21 }, () => ({ ...PULSO }));

  const bases: [Dedo, number, number][] = [
    ["indicador", 5, -0.08],
    ["medio", 9, 0],
    ["anelar", 13, 0.05],
    ["minimo", 17, 0.1],
  ];
  for (const [dedo, inicio, desvio] of bases) {
    const base = { x: PULSO.x + desvio, y: PULSO.y - PALMA, z: 0 };
    const meio = { x: base.x, y: base.y - 0.1, z: 0 };
    const ponta = pontoNoAngulo(PULSO, meio, dedos[dedo], 0.1);
    pontos[inicio] = base;
    pontos[inicio + 1] = meio;
    pontos[inicio + 2] = media(meio, ponta);
    pontos[inicio + 3] = ponta;
  }

  // O polegar é montado a partir da ponta, para controlar a abertura.
  const pontaDoIndicador = pontos[8]!;
  const ponta = { ...pontaDoIndicador, x: pontaDoIndicador.x - abertura * PALMA };
  const articulacao = { x: ponta.x, y: ponta.y + 0.08, z: 0 };
  const inicio = pontoNoAngulo(ponta, articulacao, dedos.polegar, 0.12);
  pontos[4] = ponta;
  pontos[3] = articulacao;
  pontos[2] = media(articulacao, inicio);
  pontos[1] = inicio;

  return pontos.map((ponto) => girar(espelhada ? { ...ponto, x: 1 - ponto.x } : ponto, rotacao));
}

/** Ponto a `tamanho` de `meio`, formando com `a` o ângulo pedido. */
function pontoNoAngulo(a: Ponto, meio: Ponto, graus: number, tamanho: number): Ponto {
  const direcao = Math.atan2(a.y - meio.y, a.x - meio.x) + (graus * Math.PI) / 180;
  return {
    x: meio.x + tamanho * Math.cos(direcao),
    y: meio.y + tamanho * Math.sin(direcao),
    z: 0,
  };
}

function media(a: Ponto, b: Ponto): Ponto {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
}

function girar(ponto: Ponto, graus: number): Ponto {
  const r = (graus * Math.PI) / 180;
  const x = ponto.x - 0.5;
  const y = ponto.y - 0.5;
  return {
    x: 0.5 + x * Math.cos(r) - y * Math.sin(r),
    y: 0.5 + x * Math.sin(r) + y * Math.cos(r),
    z: ponto.z,
  };
}

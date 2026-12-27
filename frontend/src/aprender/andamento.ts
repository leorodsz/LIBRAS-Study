import type { Licao, Resultado } from "../api/aprendizado";
import { resultadosDo, trocarPorPergunta, usaCamera, type Exercicio } from "./exercicios";

export interface Passo {
  exercicio: Exercicio;
  /** Voltou porque a pessoa errou: não conta de novo no resultado. */
  repetido: boolean;
}

/** O andamento de uma lição, do primeiro exercício ao último. */
export interface Andamento {
  passos: Passo[];
  posicao: number;
  resultados: Resultado[];
}

export type Acao =
  /** Terminou o exercício atual. `resultados` só é preciso na soletração, letra a letra. */
  | { tipo: "terminar"; acertou: boolean; resultados?: Resultado[] }
  | { tipo: "semCamera"; licoes: readonly Licao[] };

export function comecar(exercicios: Exercicio[]): Andamento {
  return {
    passos: exercicios.map((exercicio) => ({ exercicio, repetido: false })),
    posicao: 0,
    resultados: [],
  };
}

export const terminou = ({ passos, posicao }: Andamento) => posicao >= passos.length;

export function andar(atual: Andamento, acao: Acao): Andamento {
  const { passos, posicao, resultados } = atual;
  if (acao.tipo === "semCamera") {
    return {
      ...atual,
      passos: passos.map((passo, i) =>
        i >= posicao && usaCamera(passo.exercicio)
          ? { ...passo, exercicio: trocarPorPergunta(passo.exercicio, acao.licoes) }
          : passo,
      ),
    };
  }

  const passo = passos[posicao];
  if (!passo) return atual;
  return {
    passos: acao.acertou ? passos : repetirDepois(passos, posicao),
    posicao: posicao + 1,
    resultados: passo.repetido
      ? resultados
      : [...resultados, ...(acao.resultados ?? resultadosDo(passo.exercicio, acao.acertou))],
  };
}

/**
 * Pergunta errada volta no fim das perguntas, até a pessoa acertar. Exercício de
 * câmera não volta: o reconhecimento pode ser quem errou, e isso prenderia a pessoa.
 */
function repetirDepois(passos: Passo[], posicao: number): Passo[] {
  const errado = passos[posicao]!;
  if (usaCamera(errado.exercicio)) return passos;
  const camera = passos.findIndex((passo, i) => i > posicao && usaCamera(passo.exercicio));
  const destino = camera < 0 ? passos.length : camera;
  return [
    ...passos.slice(0, destino),
    { exercicio: errado.exercicio, repetido: true },
    ...passos.slice(destino),
  ];
}

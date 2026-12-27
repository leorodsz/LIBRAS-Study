import type { Licao, Resultado } from "../api/aprendizado";
import { SINAIS, type Sinal } from "../pratica/reconhecimento/sinais";

export interface PalavraDaLicao {
  texto: string;
  sinais: Sinal[];
}

/** Perguntas: respondidas com um clique. */
export type Pergunta =
  /** Mostra o desenho e pergunta que sinal é. */
  | { tipo: "qualSinal"; sinal: Sinal; opcoes: Sinal[] }
  /** Diz o nome e pergunta qual é o desenho. */
  | { tipo: "qualDesenho"; sinal: Sinal; opcoes: Sinal[] }
  /** Mostra os desenhos em sequência e pergunta que palavra formam. */
  | { tipo: "lerPalavra"; palavra: PalavraDaLicao; opcoes: string[] };

export type Exercicio =
  | { tipo: "conhecer"; sinal: Sinal }
  | Pergunta
  /** Feitos com a mão, na câmera. */
  | { tipo: "fazer"; sinal: Sinal; mostrarDesenho: boolean }
  | { tipo: "soletrar"; palavra: PalavraDaLicao };

export type ExercicioDeCamera = Extract<Exercicio, { tipo: "fazer" | "soletrar" }>;

export function usaCamera(exercicio: Exercicio): exercicio is ExercicioDeCamera {
  return exercicio.tipo === "fazer" || exercicio.tipo === "soletrar";
}

/** Sinais que o exercício avalia, sem repetir. Apresentar um sinal não avalia nada. */
export function sinaisDo(exercicio: Exercicio): Sinal[] {
  switch (exercicio.tipo) {
    case "conhecer":
      return [];
    case "lerPalavra":
    case "soletrar":
      return [...new Set(exercicio.palavra.sinais)];
    default:
      return [exercicio.sinal];
  }
}

const OPCOES_POR_PERGUNTA = 4;

// Para completar as opções quando a lição tem poucas palavras.
const OUTRAS_PALAVRAS = ["ELA", "OCA", "CAIO", "OLEO", "LILA", "ECO"];

export type Sorteio = () => number;

/**
 * Transforma a lição em exercícios. Primeiro as perguntas, depois a câmera: assim
 * ela liga uma vez só, e a pessoa não alterna entre a mão no ar e o mouse.
 *
 * Devolve null se a API mandar um sinal que esta versão do site não conhece.
 */
export function montarExercicios(
  licao: Licao,
  licoes: readonly Licao[],
  sorteio: Sorteio = Math.random,
): Exercicio[] | null {
  const sinais = buscarTodos(licao.sinais);
  const palavras = licao.palavras.map(({ texto, sinais }) => ({ texto, sinais: buscarTodos(sinais) }));
  if (!sinais || !palavras.every((palavra): palavra is PalavraDaLicao => palavra.sinais !== null)) {
    return null;
  }

  if (palavras.length > 0) {
    return [
      ...palavras.map((palavra) => criarLeitura(palavra, licoes, sorteio)),
      ...palavras.map((palavra): Exercicio => ({ tipo: "soletrar", palavra })),
    ];
  }

  const anteriores = licoes.slice(0, licoes.indexOf(licao)).flatMap((anterior) => anterior.sinais);
  const novos = sinais.filter((sinal) => !anteriores.includes(sinal.id));
  const misturados = embaralhar(sinais, sorteio);
  // Na câmera, os misturados vêm logo depois dos novos. Se o mesmo sinal caísse duas
  // vezes seguidas, a mão que ainda está no ar contaria como o segundo acerto.
  if (misturados.length > 1 && misturados[0] === novos.at(-1)) misturados.push(misturados.shift()!);
  return [
    ...novos.flatMap((sinal): Exercicio[] => [
      { tipo: "conhecer", sinal },
      criarPergunta("qualSinal", sinal, sorteio),
    ]),
    ...misturados.map((sinal, i) =>
      // Na revisão, alterna os dois tipos; na lição nova, falta só o segundo.
      criarPergunta(novos.length === 0 && i % 2 === 0 ? "qualSinal" : "qualDesenho", sinal, sorteio),
    ),
    ...novos.map((sinal): Exercicio => ({ tipo: "fazer", sinal, mostrarDesenho: true })),
    ...misturados.map((sinal): Exercicio => ({ tipo: "fazer", sinal, mostrarDesenho: false })),
  ];
}

/**
 * Para quem não tem câmera ou não pode usá-la agora: cada exercício de câmera
 * vira uma pergunta sobre os mesmos sinais.
 */
export function trocarPorPergunta(
  exercicio: ExercicioDeCamera,
  licoes: readonly Licao[],
  sorteio: Sorteio = Math.random,
): Pergunta {
  if (exercicio.tipo === "soletrar") return criarLeitura(exercicio.palavra, licoes, sorteio);
  return criarPergunta(exercicio.mostrarDesenho ? "qualSinal" : "qualDesenho", exercicio.sinal, sorteio);
}

export function resultadosDo(exercicio: Exercicio, acertou: boolean): Resultado[] {
  return sinaisDo(exercicio).map((sinal) => ({ sinal: sinal.id, acertou }));
}

function criarPergunta(
  tipo: "qualSinal" | "qualDesenho",
  sinal: Sinal,
  sorteio: Sorteio,
): Pergunta {
  const outros = embaralhar(
    SINAIS.filter((outro) => outro !== sinal),
    sorteio,
  );
  return {
    tipo,
    sinal,
    opcoes: embaralhar([sinal, ...outros.slice(0, OPCOES_POR_PERGUNTA - 1)], sorteio),
  };
}

function criarLeitura(
  palavra: PalavraDaLicao,
  licoes: readonly Licao[],
  sorteio: Sorteio,
): Pergunta {
  const conhecidas = licoes.flatMap((licao) => licao.palavras.map(({ texto }) => texto));
  const semAcento = (texto: string) => texto.normalize("NFD").replace(/\p{M}/gu, "");
  // Palavras de tamanho parecido, para a resposta não se entregar pelo comprimento.
  const outras = embaralhar([...new Set([...conhecidas, ...OUTRAS_PALAVRAS])], sorteio)
    .filter((texto) => semAcento(texto) !== semAcento(palavra.texto))
    .filter((texto, i, todas) => todas.findIndex((t) => semAcento(t) === semAcento(texto)) === i)
    .sort((a, b) => distancia(a, palavra.texto) - distancia(b, palavra.texto));
  return {
    tipo: "lerPalavra",
    palavra,
    opcoes: embaralhar([palavra.texto, ...outras.slice(0, OPCOES_POR_PERGUNTA - 1)], sorteio),
  };
}

const distancia = (a: string, b: string) => Math.abs(a.length - b.length);

function buscarTodos(ids: readonly string[]): Sinal[] | null {
  const sinais = ids.map((id) => SINAIS.find((sinal) => sinal.id === id));
  return sinais.every((sinal) => sinal !== undefined) ? sinais : null;
}

function embaralhar<T>(itens: readonly T[], sorteio: Sorteio): T[] {
  const lista = [...itens];
  for (let i = lista.length - 1; i > 0; i--) {
    const j = Math.floor(sorteio() * (i + 1));
    [lista[i], lista[j]] = [lista[j]!, lista[i]!];
  }
  return lista;
}

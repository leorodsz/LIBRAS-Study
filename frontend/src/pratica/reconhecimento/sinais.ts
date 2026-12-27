import type { Curva, Dedo } from "./formaDaMao";

export type IdDoSinal = "a" | "c" | "e" | "i" | "l" | "o" | "eu-te-amo" | "de-boa";

export interface Sinal {
  id: IdDoSinal;
  tipo: "letra" | "gesto";
  /** Texto curto para botões: "A", "De boa". */
  rotulo: string;
  /** Como aparece numa frase: "a letra A", "o gesto “De boa”". */
  nome: string;
  /** Como fazer, em palavras. Também descreve o desenho para quem não o vê. */
  comoFazer: string;
  desenho: string;
  regra: Regra;
}

export interface Regra {
  /** Formas aceitas para cada dedo. */
  dedos: Record<Dedo, readonly Curva[]>;
  /** Distância entre as pontas do polegar e do indicador, quando ela importa. */
  pontas?: "juntas" | "separadas";
}

// As combinações vieram do app antigo (src/Letra*gesto.js), que somava pesos por
// dedo e por direção. Aqui ficou só o que define cada sinal. ATENÇÃO: nem as
// regras nem os desenhos foram revisados por pessoa fluente em LIBRAS (LBS-024).
const RETO: readonly Curva[] = ["esticado"];
const FECHADO: readonly Curva[] = ["dobrado"];
const CURVO: readonly Curva[] = ["meioDobrado"];
const NAO_RETO: readonly Curva[] = ["meioDobrado", "dobrado"];
const NAO_FECHADO: readonly Curva[] = ["esticado", "meioDobrado"];

export const SINAIS: readonly Sinal[] = [
  {
    id: "a",
    tipo: "letra",
    rotulo: "A",
    nome: "a letra A",
    comoFazer: "Mão fechada, com o polegar esticado ao lado do indicador.",
    desenho: "/sinais/a.svg",
    regra: {
      dedos: { polegar: RETO, indicador: FECHADO, medio: FECHADO, anelar: FECHADO, minimo: FECHADO },
    },
  },
  {
    id: "c",
    tipo: "letra",
    rotulo: "C",
    nome: "a letra C",
    comoFazer: "Dedos juntos e curvados, com o polegar afastado, no formato da letra C.",
    desenho: "/sinais/c.svg",
    regra: {
      dedos: { polegar: NAO_FECHADO, indicador: CURVO, medio: CURVO, anelar: CURVO, minimo: CURVO },
      pontas: "separadas",
    },
  },
  {
    id: "e",
    tipo: "letra",
    rotulo: "E",
    nome: "a letra E",
    comoFazer: "Os quatro dedos dobrados para dentro, com o polegar dobrado na frente da palma.",
    desenho: "/sinais/e.svg",
    regra: {
      dedos: { polegar: NAO_RETO, indicador: FECHADO, medio: FECHADO, anelar: FECHADO, minimo: FECHADO },
    },
  },
  {
    id: "i",
    tipo: "letra",
    rotulo: "I",
    nome: "a letra I",
    comoFazer: "Só o dedo mínimo esticado para cima. Os outros dedos ficam fechados.",
    desenho: "/sinais/i.svg",
    regra: {
      dedos: { polegar: NAO_RETO, indicador: NAO_RETO, medio: NAO_RETO, anelar: NAO_RETO, minimo: RETO },
    },
  },
  {
    id: "l",
    tipo: "letra",
    rotulo: "L",
    nome: "a letra L",
    comoFazer: "Indicador esticado para cima e polegar para o lado, formando um L.",
    desenho: "/sinais/l.svg",
    regra: {
      dedos: { polegar: RETO, indicador: RETO, medio: NAO_RETO, anelar: NAO_RETO, minimo: NAO_RETO },
    },
  },
  {
    id: "o",
    tipo: "letra",
    rotulo: "O",
    nome: "a letra O",
    comoFazer: "Dedos curvados até as pontas encostarem no polegar, formando um círculo.",
    desenho: "/sinais/o.svg",
    regra: {
      dedos: { polegar: NAO_FECHADO, indicador: CURVO, medio: CURVO, anelar: CURVO, minimo: CURVO },
      pontas: "juntas",
    },
  },
  {
    id: "eu-te-amo",
    tipo: "gesto",
    rotulo: "Eu te amo",
    nome: "o gesto “Eu te amo”",
    comoFazer: "Polegar, indicador e mínimo esticados. O médio e o anelar ficam fechados.",
    desenho: "/sinais/eu-te-amo.svg",
    regra: {
      dedos: { polegar: RETO, indicador: RETO, medio: NAO_RETO, anelar: NAO_RETO, minimo: RETO },
    },
  },
  {
    id: "de-boa",
    tipo: "gesto",
    rotulo: "De boa",
    nome: "o gesto “De boa”",
    comoFazer: "Polegar e mínimo esticados. Os três dedos do meio ficam fechados.",
    desenho: "/sinais/de-boa.svg",
    regra: {
      dedos: { polegar: RETO, indicador: NAO_RETO, medio: NAO_RETO, anelar: NAO_RETO, minimo: RETO },
    },
  },
];

export const LETRAS = SINAIS.filter((sinal) => sinal.tipo === "letra");
export const GESTOS = SINAIS.filter((sinal) => sinal.tipo === "gesto");

export function buscarSinal(id: IdDoSinal): Sinal {
  const sinal = SINAIS.find((item) => item.id === id);
  if (!sinal) throw new Error(`sinal desconhecido: ${id}`);
  return sinal;
}

import type { Licao, Progresso } from "../api/aprendizado";
import { json } from "./apiFalsa";

export const LICOES: Licao[] = [
  licao("letras-a-l", "Primeiras letras", "Letras A e L", ["a", "l"]),
  licao("letras-i-o", "Primeiras letras", "Letras I e O", ["i", "o"]),
  licao("revisao", "Primeiras letras", "Revisão", ["a", "l", "i", "o"]),
  {
    ...licao("palavras", "Soletrar palavras", "Primeiras palavras", ["i", "o", "l", "a"]),
    palavras: [
      { texto: "OI", sinais: ["o", "i"] },
      { texto: "OLÁ", sinais: ["o", "l", "a"] },
    ],
  },
];

function licao(id: string, unidade: string, titulo: string, sinais: string[]): Licao {
  return { id, unidade, titulo, descricao: `Sobre ${titulo}.`, sinais, palavras: [], xp: 10 };
}

export const SEM_PROGRESSO: Progresso = {
  xp: 0,
  xpSemana: 0,
  diasSeguidos: 0,
  praticouHoje: false,
  licoesConcluidas: [],
  sinais: [],
};

export const comProgresso = (progresso: Partial<Progresso>) => () =>
  json(200, { progresso: { ...SEM_PROGRESSO, ...progresso } });

export const ROTAS_DA_TRILHA = {
  "GET /lessons": () => json(200, { licoes: LICOES }),
  "GET /me/progress": comProgresso({}),
  "GET /ranking": () =>
    json(200, { ranking: { semanaDesde: "2026-12-21", posicoes: [], voce: null } }),
};

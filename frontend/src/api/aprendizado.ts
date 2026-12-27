import { ehObjeto, requisitar } from "./cliente";

export interface Palavra {
  texto: string;
  sinais: string[];
}

export interface Licao {
  id: string;
  unidade: string;
  titulo: string;
  descricao: string;
  sinais: string[];
  palavras: Palavra[];
  xp: number;
}

export interface ProgressoDoSinal {
  sinal: string;
  acertos: number;
  erros: number;
}

export interface Progresso {
  xp: number;
  xpSemana: number;
  diasSeguidos: number;
  praticouHoje: boolean;
  licoesConcluidas: string[];
  sinais: ProgressoDoSinal[];
}

export interface Resultado {
  sinal: string;
  acertou: boolean;
}

export interface LicaoConcluida {
  xpGanho: number;
  primeiraVez: boolean;
  progresso: Progresso;
}

export interface PosicaoNoRanking {
  posicao: number;
  apelido: string;
  xp: number;
  voce: boolean;
}

export interface Ranking {
  posicoes: PosicaoNoRanking[];
  /** null para quem não participa. */
  voce: { apelido: string; xp: number; posicao: number | null } | null;
}

// Leitores: conferem o formato antes de a tela usar. Lançam erro se não bater.
function objeto(valor: unknown): Record<string, unknown> {
  if (!ehObjeto(valor)) throw new Error("esperava um objeto");
  return valor;
}
function texto(valor: unknown): string {
  if (typeof valor !== "string") throw new Error("esperava um texto");
  return valor;
}
function numero(valor: unknown): number {
  if (typeof valor !== "number") throw new Error("esperava um número");
  return valor;
}
function logico(valor: unknown): boolean {
  if (typeof valor !== "boolean") throw new Error("esperava sim ou não");
  return valor;
}
function lista<T>(valor: unknown, ler: (item: unknown) => T): T[] {
  if (!Array.isArray(valor)) throw new Error("esperava uma lista");
  return valor.map(ler);
}

function lerLicao(valor: unknown): Licao {
  const licao = objeto(valor);
  return {
    id: texto(licao.id),
    unidade: texto(licao.unidade),
    titulo: texto(licao.titulo),
    descricao: texto(licao.descricao),
    sinais: lista(licao.sinais, texto),
    palavras: lista(licao.palavras, (item) => {
      const palavra = objeto(item);
      return { texto: texto(palavra.texto), sinais: lista(palavra.sinais, texto) };
    }),
    xp: numero(licao.xp),
  };
}

function lerProgresso(valor: unknown): Progresso {
  const progresso = objeto(valor);
  return {
    xp: numero(progresso.xp),
    xpSemana: numero(progresso.xpSemana),
    diasSeguidos: numero(progresso.diasSeguidos),
    praticouHoje: logico(progresso.praticouHoje),
    licoesConcluidas: lista(progresso.licoesConcluidas, texto),
    sinais: lista(progresso.sinais, (item) => {
      const sinal = objeto(item);
      return {
        sinal: texto(sinal.sinal),
        acertos: numero(sinal.acertos),
        erros: numero(sinal.erros),
      };
    }),
  };
}

export const buscarLicoes = (sinal?: AbortSignal) =>
  requisitar("GET", "/lessons", {
    sinal,
    ler: (dados) => lista(objeto(dados).licoes, lerLicao),
  });

export const buscarProgresso = (sinal?: AbortSignal) =>
  requisitar("GET", "/me/progress", {
    sinal,
    ler: (dados) => lerProgresso(objeto(dados).progresso),
  });

export const concluirLicao = (id: string, resultados: Resultado[]) =>
  requisitar("POST", `/me/lessons/${encodeURIComponent(id)}/complete`, {
    corpo: { resultados },
    ler: (dados): LicaoConcluida => {
      const conclusao = objeto(dados);
      return {
        xpGanho: numero(conclusao.xpGanho),
        primeiraVez: logico(conclusao.primeiraVez),
        progresso: lerProgresso(conclusao.progresso),
      };
    },
  });

export const buscarRanking = (sinal?: AbortSignal) =>
  requisitar("GET", "/ranking", {
    sinal,
    ler: (dados): Ranking => {
      const ranking = objeto(objeto(dados).ranking);
      const voce = ranking.voce === null ? null : objeto(ranking.voce);
      return {
        posicoes: lista(ranking.posicoes, (item) => {
          const linha = objeto(item);
          return {
            posicao: numero(linha.posicao),
            apelido: texto(linha.apelido),
            xp: numero(linha.xp),
            voce: logico(linha.voce),
          };
        }),
        voce: voce && {
          apelido: texto(voce.apelido),
          xp: numero(voce.xp),
          posicao: voce.posicao === null ? null : numero(voce.posicao),
        },
      };
    },
  });

export const entrarNoRanking = (apelido: string) =>
  requisitar("PUT", "/me/ranking", { corpo: { apelido } });

export const sairDoRanking = () => requisitar("DELETE", "/me/ranking");

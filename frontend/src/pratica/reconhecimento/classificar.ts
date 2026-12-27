import { medirForma, type Dedo, type FormaDaMao } from "./formaDaMao";
import { SINAIS, type IdDoSinal, type Regra } from "./sinais";
import type { Ponto } from "./tipos";

// Em proporção ao tamanho da palma. Entre um limite e outro fica a dúvida entre
// O e C, e é melhor não responder do que responder errado.
export const PONTAS_JUNTAS_ATE = 0.35;
export const PONTAS_SEPARADAS_DESDE = 0.45;

/**
 * Diz qual sinal conhecido combina com a mão, ou null. Só faz contas com os
 * pontos: não depende de câmera, de navegador nem do MediaPipe.
 */
export function classificar(pontos: readonly Ponto[]): IdDoSinal | null {
  const forma = medirForma(pontos);
  if (!forma.emPe) return null;
  return SINAIS.find((sinal) => combina(forma, sinal.regra))?.id ?? null;
}

export function combina(forma: FormaDaMao, regra: Regra): boolean {
  const dedos = Object.keys(regra.dedos) as Dedo[];
  if (!dedos.every((dedo) => regra.dedos[dedo].includes(forma.dedos[dedo]))) return false;
  if (regra.pontas === "juntas") return forma.aberturaDasPontas <= PONTAS_JUNTAS_ATE;
  if (regra.pontas === "separadas") return forma.aberturaDasPontas >= PONTAS_SEPARADAS_DESDE;
  return true;
}

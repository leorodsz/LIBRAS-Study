import { PONTAS_JUNTAS_ATE, PONTAS_SEPARADAS_DESDE } from "./classificar";
import { medirForma, type Curva, type Dedo } from "./formaDaMao";
import type { Sinal } from "./sinais";
import type { Ponto } from "./tipos";

const NOME_DO_DEDO: Record<Dedo, string> = {
  polegar: "o polegar",
  indicador: "o indicador",
  medio: "o médio",
  anelar: "o anelar",
  minimo: "o mínimo",
};
const DEDOS = Object.keys(NOME_DO_DEDO) as Dedo[];

const ABERTURA: Record<Curva, number> = { dobrado: 0, meioDobrado: 1, esticado: 2 };

/**
 * Diz UMA coisa para corrigir, a que envolve mais dedos. Várias instruções ao
 * mesmo tempo seriam difíceis de seguir com a mão no ar. Devolve null quando a
 * mão já está como o sinal pede.
 */
export function dicaPara(pontos: readonly Ponto[], { regra }: Sinal): string | null {
  const forma = medirForma(pontos);
  if (!forma.emPe) return "Deixe a mão em pé, com os dedos para cima.";

  const ajustes = new Map<string, Dedo[]>();
  for (const dedo of DEDOS) {
    const verbo = ajusteDoDedo(forma.dedos[dedo], regra.dedos[dedo]);
    if (verbo) ajustes.set(verbo, [...(ajustes.get(verbo) ?? []), dedo]);
  }
  const maior = [...ajustes].sort(([, a], [, b]) => b.length - a.length)[0];
  if (maior) return `${maior[0]} ${listar(maior[1])}.`;

  if (regra.pontas === "juntas" && forma.aberturaDasPontas > PONTAS_JUNTAS_ATE) {
    return "Encoste a ponta do indicador na ponta do polegar.";
  }
  if (regra.pontas === "separadas" && forma.aberturaDasPontas < PONTAS_SEPARADAS_DESDE) {
    return "Afaste o polegar do indicador.";
  }
  return null;
}

function ajusteDoDedo(atual: Curva, aceitas: readonly Curva[]): string | null {
  if (aceitas.includes(atual)) return null;
  const limites = aceitas.map((curva) => ABERTURA[curva]);
  if (ABERTURA[atual] < Math.min(...limites)) {
    return Math.min(...limites) === ABERTURA.esticado ? "Estique" : "Abra um pouco";
  }
  return Math.max(...limites) === ABERTURA.dobrado ? "Feche bem" : "Dobre";
}

function listar(dedos: Dedo[]): string {
  if (dedos.length === DEDOS.length) return "todos os dedos";
  if (dedos.length === 4 && !dedos.includes("polegar")) return "os quatro dedos, menos o polegar";
  const nomes = dedos.map((dedo) => NOME_DO_DEDO[dedo]);
  const ultimo = nomes.pop()!;
  return nomes.length ? `${nomes.join(", ")} e ${ultimo}` : ultimo;
}

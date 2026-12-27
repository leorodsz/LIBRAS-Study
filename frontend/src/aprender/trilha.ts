import type { Licao, Progresso, ProgressoDoSinal } from "../api/aprendizado";
import { SINAIS, type Sinal } from "../pratica/reconhecimento/sinais";

export type SituacaoDaLicao = "concluida" | "atual" | "bloqueada";

export interface Unidade {
  titulo: string;
  licoes: { licao: Licao; situacao: SituacaoDaLicao }[];
}

/**
 * Marca o que já foi feito e o que está aberto. A regra é a mesma da API, que é
 * quem de fato impede pular lições: cada uma abre depois da anterior.
 */
export function montarTrilha(licoes: readonly Licao[], concluidas: readonly string[]): Unidade[] {
  const unidades: Unidade[] = [];
  licoes.forEach((licao, i) => {
    let situacao: SituacaoDaLicao = "bloqueada";
    if (concluidas.includes(licao.id)) situacao = "concluida";
    else if (i === 0 || concluidas.includes(licoes[i - 1]!.id)) situacao = "atual";

    if (unidades.at(-1)?.titulo !== licao.unidade) {
      unidades.push({ titulo: licao.unidade, licoes: [] });
    }
    unidades.at(-1)!.licoes.push({ licao, situacao });
  });
  return unidades;
}

/** A lição que vem depois desta, se houver. */
export function proximaLicao(licoes: readonly Licao[], id: string): Licao | null {
  const posicao = licoes.findIndex((licao) => licao.id === id);
  return posicao < 0 ? null : (licoes[posicao + 1] ?? null);
}

const MAXIMO_PARA_REVISAR = 3;
const BOM_APROVEITAMENTO = 0.8;

/** Os sinais com menor aproveitamento, do pior para o melhor. */
export function sinaisParaRevisar(progresso: Progresso): Sinal[] {
  const aproveitamento = ({ acertos, erros }: ProgressoDoSinal) => acertos / (acertos + erros || 1);
  return progresso.sinais
    .filter((item) => aproveitamento(item) < BOM_APROVEITAMENTO)
    .sort((a, b) => aproveitamento(a) - aproveitamento(b))
    .flatMap((item) => SINAIS.find((sinal) => sinal.id === item.sinal) ?? [])
    .slice(0, MAXIMO_PARA_REVISAR);
}

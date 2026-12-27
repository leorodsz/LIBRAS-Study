import type { Location } from "react-router";

const DESTINO_PADRAO = "/aprender";

/**
 * Aceita só caminhos deste site. Sem isso, um link malicioso poderia usar o
 * nosso login para mandar a pessoa a um site falso ("open redirect").
 */
export function destinoInterno(valor: unknown): string {
  if (typeof valor !== "string") return DESTINO_PADRAO;
  // O navegador entende "//site.com" e "/\site.com" como outro site, e ignora
  // caracteres de controle (como tab), que poderiam disfarçar esses casos.
  // eslint-disable-next-line no-control-regex
  const suspeito = valor.startsWith("//") || /[\\\u0000-\u001f]/.test(valor);
  if (!valor.startsWith("/") || suspeito) return DESTINO_PADRAO;
  return valor;
}

/** Estado de navegação usado para voltar à página pedida depois do login. */
export interface EstadoDeNavegacao {
  voltarPara: string;
}

export function lerDestino(localizacao: Location): string {
  const estado: unknown = localizacao.state;
  const pedido =
    typeof estado === "object" && estado !== null && "voltarPara" in estado
      ? estado.voltarPara
      : null;
  return destinoInterno(pedido);
}

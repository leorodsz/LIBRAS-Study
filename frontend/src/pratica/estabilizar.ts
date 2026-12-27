/**
 * Evita que o texto fique piscando: um valor novo só vale depois de aparecer
 * várias vezes seguidas. Devolve sempre o último valor confirmado.
 */
export function criarEstabilizador<T>(inicial: T, repeticoes: number): (valor: T) => T {
  let confirmado = inicial;
  let candidato = inicial;
  let vezes = 0;
  return (valor) => {
    vezes = valor === candidato ? vezes + 1 : 1;
    candidato = valor;
    if (vezes >= repeticoes) confirmado = candidato;
    return confirmado;
  };
}

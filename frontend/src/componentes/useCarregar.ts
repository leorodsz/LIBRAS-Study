import { useCallback, useEffect, useState } from "react";
import { ErroApi } from "../api/erros";

export type Carga<T> =
  | { situacao: "carregando" }
  | { situacao: "pronta"; dados: T }
  | { situacao: "falhou"; mensagem: string };

/**
 * Busca dados ao abrir a tela e cancela ao sair dela. `buscar` precisa ser estável
 * (useCallback ou função do módulo): quando ela muda, a busca recomeça.
 */
export function useCarregar<T>(buscar: (sinal: AbortSignal) => Promise<T>) {
  const [tentativa, setTentativa] = useState(0);
  const [resposta, setResposta] = useState<{ buscar: unknown; carga: Carga<T> } | null>(null);

  useEffect(() => {
    const controlador = new AbortController();
    const responder = (carga: Carga<T>) => {
      if (!controlador.signal.aborted) setResposta({ buscar, carga });
    };
    buscar(controlador.signal).then(
      (dados) => responder({ situacao: "pronta", dados }),
      (erro: unknown) =>
        responder({
          situacao: "falhou",
          mensagem: erro instanceof ErroApi ? erro.message : "Algo deu errado. Tente de novo.",
        }),
    );
    return () => controlador.abort();
  }, [buscar, tentativa]);

  /** Busca de novo, mantendo na tela o que já havia. */
  const recarregar = useCallback(() => setTentativa((n) => n + 1), []);
  // Uma resposta de outra busca (ex.: outra lição) não serve para esta.
  const carga: Carga<T> = resposta?.buscar === buscar ? resposta.carga : { situacao: "carregando" };
  return { carga, recarregar };
}

import { useCallback } from "react";
import { buscarLicoes, buscarProgresso } from "../api/aprendizado";
import { useCarregar } from "../componentes/useCarregar";
import { useSessao } from "../sessao/contexto";

/**
 * As lições e o progresso. Sem login, o progresso é null. `chave` faz a busca
 * recomeçar quando muda (ex.: ao passar para a próxima lição).
 */
export function useTrilha(chave = "") {
  const { estado } = useSessao();
  const { situacao } = estado;
  const dono = situacao === "autenticado" ? estado.usuario.id : null;

  const buscar = useCallback(
    async (sinal: AbortSignal) => {
      void chave;
      // Espera saber se há login, para não mostrar a trilha vazia a quem já avançou.
      if (situacao === "verificando") return new Promise<never>(() => {});
      const [licoes, progresso] = await Promise.all([
        buscarLicoes(sinal),
        dono === null ? null : buscarProgresso(sinal),
      ]);
      return { licoes, progresso };
    },
    [situacao, dono, chave],
  );
  return useCarregar(buscar);
}

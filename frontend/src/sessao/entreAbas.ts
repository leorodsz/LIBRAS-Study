export interface CanalEntreAbas {
  avisar: () => void;
  fechar: () => void;
}

/**
 * Avisa as outras abas do site que o login mudou (entrou, saiu, trocou nome).
 * Sem isso, uma aba antiga continuaria mostrando os dados de quem já saiu.
 * A mensagem não leva nenhum dado: cada aba pergunta de novo à API.
 */
export function abrirCanalEntreAbas(aoMudar: () => void): CanalEntreAbas {
  if (typeof BroadcastChannel === "undefined") {
    return { avisar: () => {}, fechar: () => {} };
  }
  const canal = new BroadcastChannel("libras-study-sessao");
  canal.onmessage = aoMudar;
  return {
    avisar: () => canal.postMessage("mudou"),
    fechar: () => canal.close(),
  };
}

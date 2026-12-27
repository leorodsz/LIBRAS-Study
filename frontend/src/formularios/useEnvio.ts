import { useEffect, useRef, useState } from "react";
import { ErroApi, type CodigoDeErro } from "../api/erros";

/** Mensagem de erro por campo; "geral" é a que aparece no topo do formulário. */
export type Erros<Campo extends string> = Partial<Record<Campo | "geral", string | undefined>>;

interface Envio<Campo extends string> {
  validar: () => Erros<Campo>;
  acao: () => Promise<void>;
  /** Em qual campo mostrar cada erro da API. Os outros viram erro geral. */
  campoDoErro?: Partial<Record<CodigoDeErro, Campo>>;
}

/**
 * Parte comum dos formulários: valida, envia uma vez só, mostra os erros e leva
 * o foco ao primeiro campo com problema.
 */
export function useEnvio<Campo extends string>() {
  const formulario = useRef<HTMLFormElement>(null);
  const emAndamento = useRef(false);
  const [enviando, setEnviando] = useState(false);
  const [erros, setErros] = useState<Erros<Campo>>({});

  useEffect(() => {
    formulario.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [erros]);

  /** Devolve true se a ação terminou bem. */
  async function enviar({ validar, acao, campoDoErro = {} }: Envio<Campo>): Promise<boolean> {
    if (emAndamento.current) return false; // clique duplo ou Enter repetido
    const problemas = validar();
    setErros(problemas);
    if (Object.values(problemas).some(Boolean)) return false;

    emAndamento.current = true;
    setEnviando(true);
    try {
      await acao();
      return true;
    } catch (erro) {
      setErros(traduzirErro(erro, campoDoErro));
      return false;
    } finally {
      emAndamento.current = false;
      setEnviando(false);
    }
  }

  return { formulario, enviando, erros, enviar };
}

function traduzirErro<Campo extends string>(
  erro: unknown,
  campoDoErro: Partial<Record<CodigoDeErro, Campo>>,
): Erros<Campo> {
  const errosNovos: Erros<Campo> = {};
  if (erro instanceof ErroApi) {
    errosNovos[campoDoErro[erro.codigo] ?? "geral"] = erro.message;
  } else {
    errosNovos.geral = "Algo deu errado aqui na página. Recarregue e tente de novo.";
  }
  return errosNovos;
}

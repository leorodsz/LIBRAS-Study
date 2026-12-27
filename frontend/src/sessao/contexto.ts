import { createContext, useContext } from "react";
import type { DadosDePerfil, Usuario } from "../api/conta";
import type { ErroApi } from "../api/erros";

/** Por que a pessoa ficou sem login. Define o aviso e para onde ela vai. */
export type MotivoDaSaida = "saiu" | "expirou" | "contaExcluida";

export type EstadoDaSessao =
  /** Ainda não sabemos se há login: nenhuma tela protegida pode aparecer. */
  | { situacao: "verificando" }
  | { situacao: "anonimo"; motivo: MotivoDaSaida | null }
  | { situacao: "autenticado"; usuario: Usuario }
  /** A API não respondeu: não dá para afirmar se há login ou não. */
  | { situacao: "indisponivel"; erro: ErroApi };

export interface Sessao {
  estado: EstadoDaSessao;
  verificarDeNovo: () => void;
  entrar: (email: string, senha: string) => Promise<void>;
  sair: () => Promise<void>;
  atualizarPerfil: (dados: DadosDePerfil) => Promise<void>;
  excluirConta: (senhaAtual: string) => Promise<void>;
  dispensarAviso: () => void;
}

export const ContextoDaSessao = createContext<Sessao | null>(null);

export function useSessao(): Sessao {
  const sessao = useContext(ContextoDaSessao);
  if (!sessao) throw new Error("useSessao precisa estar dentro de <ProvedorDeSessao>");
  return sessao;
}

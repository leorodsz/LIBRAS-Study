import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { registrarPerdaDeSessao } from "../api/cliente";
import * as api from "../api/conta";
import { ErroApi } from "../api/erros";
import { ContextoDaSessao, type EstadoDaSessao, type Sessao } from "./contexto";
import { abrirCanalEntreAbas, type CanalEntreAbas } from "./entreAbas";

/**
 * Guarda quem está usando o site. A resposta vem sempre de GET /me e fica só na
 * memória: nada é lido da URL nem salvo no navegador. O token fica num cookie
 * HttpOnly, que o JavaScript não enxerga.
 */
export function ProvedorDeSessao({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<EstadoDaSessao>({ situacao: "verificando" });
  // Verificação em andamento. Só a mais recente pode mudar o estado.
  const verificacao = useRef<AbortController | null>(null);
  const outrasAbas = useRef<CanalEntreAbas | null>(null);

  const cancelarVerificacao = useCallback(() => {
    verificacao.current?.abort();
    verificacao.current = null;
  }, []);

  const verificar = useCallback(async () => {
    cancelarVerificacao();
    const controlador = new AbortController();
    verificacao.current = controlador;
    try {
      const usuario = await api.buscarUsuarioAtual(controlador.signal);
      if (!controlador.signal.aborted) setEstado({ situacao: "autenticado", usuario });
    } catch (erro) {
      if (controlador.signal.aborted || !(erro instanceof ErroApi)) return;
      // 401 já foi tratado por aoPerderSessao, logo abaixo.
      if (erro.codigo === "UNAUTHORIZED") return;
      // Se já havia login na tela, uma falha de rede não deve derrubá-lo.
      setEstado((atual) =>
        atual.situacao === "autenticado" ? atual : { situacao: "indisponivel", erro },
      );
    }
  }, [cancelarVerificacao]);

  useEffect(() => {
    const cancelarRegistro = registrarPerdaDeSessao(() => {
      setEstado((atual) => {
        // Só "expirou" se havia login; numa primeira visita é apenas anônimo.
        if (atual.situacao === "autenticado") return { situacao: "anonimo", motivo: "expirou" };
        return atual.situacao === "anonimo" ? atual : { situacao: "anonimo", motivo: null };
      });
    });
    const canal = abrirCanalEntreAbas(() => void verificar());
    outrasAbas.current = canal;
    void verificar();
    return () => {
      cancelarRegistro();
      canal.fechar();
      cancelarVerificacao();
    };
  }, [verificar, cancelarVerificacao]);

  const sessao = useMemo<Sessao>(
    () => ({
      estado,
      verificarDeNovo() {
        setEstado({ situacao: "verificando" });
        void verificar();
      },
      async entrar(email, senha) {
        // Uma verificação antiga poderia responder "sem login" depois do login.
        cancelarVerificacao();
        await api.entrar(email, senha);
        const usuario = await confirmarLogin();
        setEstado({ situacao: "autenticado", usuario });
        outrasAbas.current?.avisar();
      },
      async sair() {
        // Se a API falhar, o erro sobe para a tela: o cookie só pode ser apagado
        // por ela, então não podemos fingir que a pessoa saiu.
        await api.sair();
        cancelarVerificacao();
        setEstado({ situacao: "anonimo", motivo: "saiu" });
        outrasAbas.current?.avisar();
      },
      async atualizarPerfil(dados) {
        const usuario = await api.atualizarPerfil(dados);
        setEstado({ situacao: "autenticado", usuario });
        outrasAbas.current?.avisar();
      },
      async excluirConta(senhaAtual) {
        await api.excluirConta(senhaAtual);
        cancelarVerificacao();
        setEstado({ situacao: "anonimo", motivo: "contaExcluida" });
        outrasAbas.current?.avisar();
      },
      dispensarAviso() {
        setEstado((atual) =>
          atual.situacao === "anonimo" ? { situacao: "anonimo", motivo: null } : atual,
        );
      },
    }),
    [estado, verificar, cancelarVerificacao],
  );

  return <ContextoDaSessao value={sessao}>{children}</ContextoDaSessao>;
}

/**
 * Depois do login, confirma com GET /me que o navegador guardou o cookie. Se
 * ele bloquear cookies, o login "funciona" mas a sessão não existe.
 */
async function confirmarLogin(): Promise<api.Usuario> {
  try {
    return await api.buscarUsuarioAtual();
  } catch (erro) {
    if (erro instanceof ErroApi && erro.codigo === "UNAUTHORIZED") {
      throw new ErroApi(
        "UNAUTHORIZED",
        "Seu navegador bloqueou o cookie de login. Permita cookies para este site e tente de novo.",
        401,
      );
    }
    throw erro;
  }
}

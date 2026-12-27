import { useLayoutEffect, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router";
import { ErroApi } from "../api/erros";
import { useSessao, type MotivoDaSaida } from "../sessao/contexto";
import { Aviso } from "./Aviso";
import { Cabecalho } from "./Cabecalho";
import { Rodape } from "./Rodape";

const AVISO_POR_MOTIVO: Record<MotivoDaSaida, string> = {
  saiu: "Você saiu da sua conta.",
  expirou: "Seu login terminou. Entre de novo para continuar.",
  contaExcluida: "Sua conta foi excluída.",
};

export function Layout() {
  const { estado, sair, dispensarAviso } = useSessao();
  const [erroAoSair, setErroAoSair] = useState<string | null>(null);
  const conteudo = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  const paginaAnterior = useRef(pathname);

  // Num site de página única o navegador não avisa que a página mudou. Levamos
  // o foco ao conteúdo para teclado e leitor de tela seguirem do lugar certo.
  // useLayoutEffect faz isso antes de a tela aparecer: depois, o foco poderia
  // ser tirado de um campo em que a pessoa já começou a digitar.
  useLayoutEffect(() => {
    if (paginaAnterior.current === pathname) return;
    paginaAnterior.current = pathname;
    window.scrollTo(0, 0);
    conteudo.current?.focus();
  }, [pathname]);

  async function aoSair() {
    setErroAoSair(null);
    try {
      await sair();
    } catch (erro) {
      const detalhe = erro instanceof ErroApi ? erro.message : "Tente de novo.";
      setErroAoSair(`Você ainda não saiu da conta. ${detalhe}`);
    }
  }

  const motivo = estado.situacao === "anonimo" ? estado.motivo : null;

  return (
    <>
      <a className="pular" href="#conteudo">
        Pular para o conteúdo
      </a>
      <Cabecalho aoSair={aoSair} />
      {erroAoSair && (
        <div className="avisos-do-topo">
          <Aviso tipo="erro" aoFechar={() => setErroAoSair(null)}>
            {erroAoSair}
          </Aviso>
        </div>
      )}
      {motivo && (
        <div className="avisos-do-topo">
          <Aviso tipo="informacao" aoFechar={dispensarAviso}>
            {AVISO_POR_MOTIVO[motivo]}
          </Aviso>
        </div>
      )}
      <main id="conteudo" ref={conteudo} tabIndex={-1}>
        <Outlet />
      </main>
      <Rodape />
    </>
  );
}

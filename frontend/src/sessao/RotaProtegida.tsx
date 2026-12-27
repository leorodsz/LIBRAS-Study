import { Navigate, Outlet, useLocation } from "react-router";
import { Aviso } from "../componentes/Aviso";
import { Botao } from "../componentes/Botao";
import { Carregando } from "../componentes/Carregando";
import { useSessao } from "./contexto";
import type { EstadoDeNavegacao } from "./destino";

/**
 * Envolve as rotas que exigem login. É conforto de navegação, não a proteção em
 * si: quem protege os dados é a API, que exige a sessão em cada chamada.
 */
export function RotaProtegida() {
  const { estado, verificarDeNovo } = useSessao();
  const { pathname } = useLocation();

  switch (estado.situacao) {
    case "verificando":
      return <Carregando texto="Verificando seu login..." />;
    case "indisponivel":
      return (
        <div className="pagina pagina--estreita">
          <h1>Não deu para abrir esta página</h1>
          <Aviso tipo="erro">{estado.erro.message}</Aviso>
          <Botao onClick={verificarDeNovo}>Tentar de novo</Botao>
        </div>
      );
    case "anonimo": {
      if (estado.motivo === "saiu" || estado.motivo === "contaExcluida") {
        return <Navigate to="/" replace />;
      }
      const volta: EstadoDeNavegacao = { voltarPara: pathname };
      return <Navigate to="/entrar" replace state={volta} />;
    }
    case "autenticado":
      return <Outlet />;
  }
}

import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { MemoryRouter, useLocation } from "react-router";
import { App } from "../App";
import { ProvedorDeSessao } from "../sessao/ProvedorDeSessao";

let caminhoAtual = "";

function ObservarCaminho() {
  const { pathname } = useLocation();
  useEffect(() => {
    caminhoAtual = pathname;
  }, [pathname]);
  return null;
}

/** Monta o site inteiro no caminho pedido, como a pessoa usaria. */
export function abrirSite(endereco: string, estado?: unknown) {
  const [caminho, busca = ""] = endereco.split("?");
  const tela = render(
    <MemoryRouter initialEntries={[{ pathname: caminho, search: busca && `?${busca}`, state: estado }]}>
      <ProvedorDeSessao>
        <App />
        <ObservarCaminho />
      </ProvedorDeSessao>
    </MemoryRouter>,
  );
  return { ...tela, usuario: userEvent.setup(), caminho: () => caminhoAtual };
}

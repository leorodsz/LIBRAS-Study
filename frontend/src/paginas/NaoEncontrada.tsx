import { Link } from "react-router";
import { useTitulo } from "../componentes/useTitulo";

export function NaoEncontrada() {
  useTitulo("Página não encontrada");
  return (
    <div className="pagina pagina--estreita">
      <h1>Página não encontrada</h1>
      <p className="chamada">O endereço pode estar errado ou a página pode ter mudado de lugar.</p>
      <Link className="botao botao--principal" to="/">
        Ir para o início
      </Link>
    </div>
  );
}

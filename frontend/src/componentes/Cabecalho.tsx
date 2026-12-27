import { useState } from "react";
import { Link, NavLink } from "react-router";
import { useSessao } from "../sessao/contexto";

export function Cabecalho({ aoSair }: { aoSair: () => Promise<void> }) {
  const { estado } = useSessao();
  const [saindo, setSaindo] = useState(false);

  async function clicarEmSair() {
    if (saindo) return;
    setSaindo(true);
    await aoSair();
    setSaindo(false);
  }

  return (
    <header className="cabecalho">
      <div className="cabecalho__linha">
        <Link to="/" className="marca" aria-label="LibrasStudy, página inicial">
          <img src="/logo.svg" alt="" width="40" height="40" />
          <span className="marca__nome">LibrasStudy</span>
        </Link>
        <nav className="menu" aria-label="Principal">
          <NavLink to="/aprender">Aprender</NavLink>
          <NavLink to="/praticar">Praticar</NavLink>
          {estado.situacao === "autenticado" ? (
            <>
              <NavLink to="/conta">
                <span>
                  <span className="menu__longo">Minha </span>
                  <span className="menu__conta">conta</span>
                </span>
              </NavLink>
              <button
                type="button"
                className="menu__sair"
                aria-disabled={saindo || undefined}
                onClick={() => void clicarEmSair()}
              >
                {saindo ? "Saindo..." : "Sair"}
              </button>
            </>
          ) : (
            // Enquanto verificamos o login, os links demoram um instante para
            // aparecer (CSS): quem já entrou não os vê piscar.
            <span className={estado.situacao === "verificando" ? "menu__espera" : "menu__grupo"}>
              <NavLink to="/entrar">Entrar</NavLink>
              <NavLink to="/cadastro" className="menu__destaque">
                Criar conta
              </NavLink>
            </span>
          )}
        </nav>
      </div>
    </header>
  );
}

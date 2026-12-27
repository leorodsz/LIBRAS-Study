import { useTitulo } from "../componentes/useTitulo";
import { useSessao } from "../sessao/contexto";
import { ExcluirConta } from "./conta/ExcluirConta";
import { FormularioDePerfil } from "./conta/FormularioDePerfil";
import { FormularioDeSenha } from "./conta/FormularioDeSenha";

export function MinhaConta() {
  useTitulo("Minha conta");
  const { estado } = useSessao();
  if (estado.situacao !== "autenticado") return null; // a RotaProtegida já garante
  const { usuario } = estado;

  return (
    <div className="pagina pagina--estreita">
      <h1>Minha conta</h1>
      <p className="chamada">
        Você entrou como <strong>{usuario.nome}</strong> ({usuario.email}).
      </p>
      {/* A key recria os formulários se outra pessoa entrar em outra aba. */}
      <FormularioDePerfil key={`perfil-${usuario.id}`} usuario={usuario} />
      <FormularioDeSenha key={`senha-${usuario.id}`} email={usuario.email} />
      <ExcluirConta key={`excluir-${usuario.id}`} email={usuario.email} />
    </div>
  );
}

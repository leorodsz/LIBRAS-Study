import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation } from "react-router";
import { Aviso } from "../componentes/Aviso";
import { Botao } from "../componentes/Botao";
import { Campo } from "../componentes/Campo";
import { useTitulo } from "../componentes/useTitulo";
import { useEnvio } from "../formularios/useEnvio";
import { validarEmail } from "../formularios/validacao";
import { useSessao } from "../sessao/contexto";
import { lerDestino, type EstadoDeNavegacao } from "../sessao/destino";

export function Login() {
  useTitulo("Entrar");
  const { estado, entrar } = useSessao();
  const destino: EstadoDeNavegacao = { voltarPara: lerDestino(useLocation()) };
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const { formulario, enviando, erros, enviar } = useEnvio<"email" | "senha">();

  async function aoEnviar(evento: FormEvent) {
    evento.preventDefault();
    await enviar({
      validar: () => ({
        email: validarEmail(email),
        senha: senha ? undefined : "Digite sua senha.",
      }),
      acao: () => entrar(email.trim(), senha),
    });
  }

  // Depois do login (ou se já havia um), segue para a página pedida.
  if (estado.situacao === "autenticado") return <Navigate to={destino.voltarPara} replace />;

  return (
    <div className="pagina pagina--estreita">
      <h1>Entrar</h1>
      <form ref={formulario} method="post" noValidate className="formulario" onSubmit={aoEnviar}>
        {erros.geral && <Aviso tipo="erro">{erros.geral}</Aviso>}
        <Campo
          rotulo="E-mail"
          tipo="email"
          name="email"
          autoComplete="username"
          valor={email}
          aoMudar={setEmail}
          erro={erros.email}
          required
        />
        <Campo
          rotulo="Senha"
          tipo="password"
          name="password"
          autoComplete="current-password"
          valor={senha}
          aoMudar={setSenha}
          erro={erros.senha}
          required
        />
        <Botao type="submit" ocupado={enviando ? "Entrando..." : null}>
          Entrar
        </Botao>
      </form>
      <p>
        Ainda não tem conta?{" "}
        <Link to="/cadastro" state={destino}>
          Criar conta
        </Link>
      </p>
    </div>
  );
}

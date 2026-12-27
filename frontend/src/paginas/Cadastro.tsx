import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation } from "react-router";
import { cadastrar } from "../api/conta";
import { Aviso } from "../componentes/Aviso";
import { Botao } from "../componentes/Botao";
import { Campo } from "../componentes/Campo";
import { useTitulo } from "../componentes/useTitulo";
import { useEnvio } from "../formularios/useEnvio";
import {
  DICA_DA_SENHA,
  validarEmail,
  validarNome,
  validarSenhaNova,
} from "../formularios/validacao";
import { useSessao } from "../sessao/contexto";
import { lerDestino, type EstadoDeNavegacao } from "../sessao/destino";

export function Cadastro() {
  useTitulo("Criar conta");
  const { estado } = useSessao();
  const destino: EstadoDeNavegacao = { voltarPara: lerDestino(useLocation()) };
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [concluido, setConcluido] = useState(false);
  const { formulario, enviando, erros, enviar } = useEnvio<"nome" | "email" | "senha">();

  async function aoEnviar(evento: FormEvent) {
    evento.preventDefault();
    const deuCerto = await enviar({
      validar: () => ({
        nome: validarNome(nome),
        email: validarEmail(email),
        senha: validarSenhaNova(senha),
      }),
      acao: async () => {
        await cadastrar({ nome: nome.trim(), email: email.trim(), password: senha });
      },
      campoDoErro: { EMAIL_ALREADY_EXISTS: "email" },
    });
    if (deuCerto) {
      setSenha("");
      setConcluido(true);
    }
  }

  if (estado.situacao === "autenticado") return <Navigate to={destino.voltarPara} replace />;
  if (concluido) return <CadastroConcluido destino={destino} />;

  return (
    <div className="pagina pagina--estreita">
      <h1>Criar conta</h1>
      <p className="chamada">
        A conta é opcional: <Link to="/praticar">dá para praticar sem ela</Link>. No futuro, ela vai
        guardar o seu progresso.
      </p>
      {/* method="post": se o JavaScript falhar, a senha nunca vai para a URL. */}
      <form ref={formulario} method="post" noValidate className="formulario" onSubmit={aoEnviar}>
        {erros.geral && <Aviso tipo="erro">{erros.geral}</Aviso>}
        <Campo
          rotulo="Nome"
          name="name"
          autoComplete="name"
          valor={nome}
          aoMudar={setNome}
          erro={erros.nome}
          required
        />
        <Campo
          rotulo="E-mail"
          tipo="email"
          name="email"
          autoComplete="email"
          valor={email}
          aoMudar={setEmail}
          erro={erros.email}
          required
        />
        <Campo
          rotulo="Senha"
          tipo="password"
          name="password"
          autoComplete="new-password"
          dica={DICA_DA_SENHA}
          valor={senha}
          aoMudar={setSenha}
          erro={erros.senha}
          required
        />
        <Botao type="submit" ocupado={enviando ? "Criando conta..." : null}>
          Criar conta
        </Botao>
      </form>
      <p>
        Já tem conta?{" "}
        <Link to="/entrar" state={destino}>
          Entrar
        </Link>
      </p>
    </div>
  );
}

function CadastroConcluido({ destino }: { destino: EstadoDeNavegacao }) {
  const titulo = useRef<HTMLHeadingElement>(null);
  // O formulário sumiu da tela: o foco vai para a confirmação.
  useEffect(() => titulo.current?.focus(), []);
  return (
    <div className="pagina pagina--estreita">
      <h1 ref={titulo} tabIndex={-1}>
        Conta criada
      </h1>
      <Aviso tipo="sucesso">Seu cadastro foi feito. Agora entre com seu e-mail e sua senha.</Aviso>
      <Link className="botao botao--principal" to="/entrar" state={destino}>
        Entrar
      </Link>
    </div>
  );
}

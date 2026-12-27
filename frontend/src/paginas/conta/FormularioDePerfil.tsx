import { useState, type FormEvent } from "react";
import type { Usuario } from "../../api/conta";
import { Aviso } from "../../componentes/Aviso";
import { Botao } from "../../componentes/Botao";
import { Campo } from "../../componentes/Campo";
import { useEnvio } from "../../formularios/useEnvio";
import { validarEmail, validarNome, validarSenhaAtual } from "../../formularios/validacao";
import { useSessao } from "../../sessao/contexto";

export function FormularioDePerfil({ usuario }: { usuario: Usuario }) {
  const { atualizarPerfil } = useSessao();
  const [nome, setNome] = useState(usuario.nome);
  const [email, setEmail] = useState(usuario.email);
  const [senhaAtual, setSenhaAtual] = useState("");
  const [salvo, setSalvo] = useState(false);
  const { formulario, enviando, erros, enviar } = useEnvio<"nome" | "email" | "senhaAtual">();
  // A API guarda o e-mail em minúsculas e só pede a senha se ele mudar.
  const mudouEmail = email.trim().toLowerCase() !== usuario.email;

  async function aoEnviar(evento: FormEvent) {
    evento.preventDefault();
    setSalvo(false);
    const deuCerto = await enviar({
      validar: () => ({
        nome: validarNome(nome),
        email: validarEmail(email),
        senhaAtual: mudouEmail ? validarSenhaAtual(senhaAtual) : undefined,
      }),
      acao: () =>
        atualizarPerfil({
          nome: nome.trim(),
          email: email.trim(),
          ...(mudouEmail && { currentPassword: senhaAtual }),
        }),
      campoDoErro: { EMAIL_ALREADY_EXISTS: "email", WRONG_PASSWORD: "senhaAtual" },
    });
    if (deuCerto) {
      setSenhaAtual("");
      setSalvo(true);
    }
  }

  return (
    <section className="cartao" aria-labelledby="titulo-dados">
      <h2 id="titulo-dados">Seus dados</h2>
      <form ref={formulario} method="post" noValidate className="formulario" onSubmit={aoEnviar}>
        {erros.geral && <Aviso tipo="erro">{erros.geral}</Aviso>}
        {salvo && <Aviso tipo="sucesso">Seus dados foram salvos.</Aviso>}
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
        {mudouEmail && (
          <Campo
            rotulo="Senha atual"
            tipo="password"
            name="current-password"
            autoComplete="current-password"
            dica="Pedimos a senha porque o e-mail é usado para entrar na conta."
            valor={senhaAtual}
            aoMudar={setSenhaAtual}
            erro={erros.senhaAtual}
            required
          />
        )}
        <Botao type="submit" ocupado={enviando ? "Salvando..." : null}>
          Salvar dados
        </Botao>
      </form>
    </section>
  );
}

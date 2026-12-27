import { useState, type FormEvent } from "react";
import { trocarSenha } from "../../api/conta";
import { Aviso } from "../../componentes/Aviso";
import { Botao } from "../../componentes/Botao";
import { Campo } from "../../componentes/Campo";
import { useEnvio } from "../../formularios/useEnvio";
import { DICA_DA_SENHA, validarSenhaAtual, validarSenhaNova } from "../../formularios/validacao";

export function FormularioDeSenha({ email }: { email: string }) {
  const [senhaAtual, setSenhaAtual] = useState("");
  const [senhaNova, setSenhaNova] = useState("");
  const [trocada, setTrocada] = useState(false);
  const { formulario, enviando, erros, enviar } = useEnvio<"senhaAtual" | "senhaNova">();

  async function aoEnviar(evento: FormEvent) {
    evento.preventDefault();
    setTrocada(false);
    const deuCerto = await enviar({
      validar: () => ({
        senhaAtual: validarSenhaAtual(senhaAtual),
        senhaNova: validarSenhaNova(senhaNova),
      }),
      acao: () => trocarSenha(senhaAtual, senhaNova),
      campoDoErro: { WRONG_PASSWORD: "senhaAtual" },
    });
    if (deuCerto) {
      setSenhaAtual("");
      setSenhaNova("");
      setTrocada(true);
    }
  }

  return (
    <section className="cartao" aria-labelledby="titulo-senha">
      <h2 id="titulo-senha">Trocar senha</h2>
      <form ref={formulario} method="post" noValidate className="formulario" onSubmit={aoEnviar}>
        {erros.geral && <Aviso tipo="erro">{erros.geral}</Aviso>}
        {trocada && (
          <Aviso tipo="sucesso">Senha trocada. Outros aparelhos conectados saíram da conta.</Aviso>
        )}
        <EmailParaGerenciadorDeSenhas email={email} />
        <Campo
          rotulo="Senha atual"
          tipo="password"
          name="current-password"
          autoComplete="current-password"
          valor={senhaAtual}
          aoMudar={setSenhaAtual}
          erro={erros.senhaAtual}
          required
        />
        <Campo
          rotulo="Nova senha"
          tipo="password"
          name="new-password"
          autoComplete="new-password"
          dica={DICA_DA_SENHA}
          valor={senhaNova}
          aoMudar={setSenhaNova}
          erro={erros.senhaNova}
          required
        />
        <Botao type="submit" ocupado={enviando ? "Trocando..." : null}>
          Trocar senha
        </Botao>
      </form>
    </section>
  );
}

/** Campo escondido que diz ao gerenciador de senhas de qual conta é a senha. */
export function EmailParaGerenciadorDeSenhas({ email }: { email: string }) {
  return <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />;
}

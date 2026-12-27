import { useState, type FormEvent } from "react";
import { Aviso } from "../../componentes/Aviso";
import { Botao } from "../../componentes/Botao";
import { Campo } from "../../componentes/Campo";
import { useEnvio } from "../../formularios/useEnvio";
import { validarSenhaAtual } from "../../formularios/validacao";
import { useSessao } from "../../sessao/contexto";
import { EmailParaGerenciadorDeSenhas } from "./FormularioDeSenha";

export function ExcluirConta({ email }: { email: string }) {
  const { excluirConta } = useSessao();
  const [confirmando, setConfirmando] = useState(false);
  const [cancelou, setCancelou] = useState(false);
  const [senhaAtual, setSenhaAtual] = useState("");
  const { formulario, enviando, erros, enviar } = useEnvio<"senhaAtual">();

  async function aoEnviar(evento: FormEvent) {
    evento.preventDefault();
    // Se der certo, a sessão acaba e a RotaProtegida leva para o início.
    await enviar({
      validar: () => ({ senhaAtual: validarSenhaAtual(senhaAtual) }),
      acao: () => excluirConta(senhaAtual),
      campoDoErro: { WRONG_PASSWORD: "senhaAtual" },
    });
  }

  function cancelar() {
    setConfirmando(false);
    setCancelou(true);
    setSenhaAtual("");
  }

  return (
    <section className="cartao cartao--perigo" aria-labelledby="titulo-excluir">
      <h2 id="titulo-excluir">Excluir conta</h2>
      <p>Apaga de vez seu cadastro e seu progresso. Não dá para desfazer.</p>
      {confirmando ? (
        <form ref={formulario} method="post" noValidate className="formulario" onSubmit={aoEnviar}>
          {erros.geral && <Aviso tipo="erro">{erros.geral}</Aviso>}
          <EmailParaGerenciadorDeSenhas email={email} />
          <Campo
            rotulo="Senha atual"
            tipo="password"
            name="current-password"
            autoComplete="current-password"
            dica="Digite a senha para confirmar que é você."
            valor={senhaAtual}
            aoMudar={setSenhaAtual}
            erro={erros.senhaAtual}
            autoFocus
            required
          />
          <div className="acoes">
            <Botao type="submit" variante="perigo" ocupado={enviando ? "Excluindo..." : null}>
              Excluir para sempre
            </Botao>
            <Botao variante="secundario" onClick={cancelar}>
              Cancelar
            </Botao>
          </div>
        </form>
      ) : (
        // Ao cancelar, o foco volta para este botão em vez de se perder.
        <Botao variante="perigo" autoFocus={cancelou} onClick={() => setConfirmando(true)}>
          Quero excluir minha conta
        </Botao>
      )}
    </section>
  );
}

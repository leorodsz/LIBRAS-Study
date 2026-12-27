import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import {
  buscarRanking,
  entrarNoRanking,
  sairDoRanking,
  type Ranking as DadosDoRanking,
} from "../api/aprendizado";
import { Aviso } from "../componentes/Aviso";
import { Botao } from "../componentes/Botao";
import { Campo } from "../componentes/Campo";
import { Carregando } from "../componentes/Carregando";
import { FalhaAoCarregar } from "../componentes/FalhaAoCarregar";
import { useCarregar } from "../componentes/useCarregar";
import { useTitulo } from "../componentes/useTitulo";
import { useEnvio } from "../formularios/useEnvio";
import { validarApelido } from "../formularios/validacao";

export function Ranking() {
  useTitulo("Ranking da semana");
  const { carga, recarregar } = useCarregar(buscarRanking);
  if (carga.situacao === "carregando") return <Carregando texto="Abrindo o ranking..." />;
  if (carga.situacao === "falhou") {
    return <FalhaAoCarregar mensagem={carga.mensagem} aoTentarDeNovo={recarregar} />;
  }
  const { posicoes, voce } = carga.dados;

  return (
    <div className="pagina pagina--estreita">
      <h1>Ranking da semana</h1>
      <p className="chamada">
        Soma o XP ganho desde segunda-feira. <Link to="/aprender">Voltar à trilha</Link>
      </p>
      {posicoes.length > 0 ? (
        <table className="ranking">
          <thead>
            <tr>
              <th scope="col">Posição</th>
              <th scope="col">Apelido</th>
              <th scope="col">XP</th>
            </tr>
          </thead>
          <tbody>
            {posicoes.map((linha) => (
              <tr key={linha.apelido} className={linha.voce ? "ranking__voce" : ""}>
                <td>{linha.posicao}º</td>
                <td>
                  {linha.apelido}
                  {linha.voce && " (você)"}
                </td>
                <td>{linha.xp}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>Ninguém pontuou nesta semana ainda.</p>
      )}
      <SuaParticipacao key={voce?.apelido ?? ""} voce={voce} aoMudar={recarregar} />
    </div>
  );
}

function SuaParticipacao(props: { voce: DadosDoRanking["voce"]; aoMudar: () => void }) {
  const { voce, aoMudar } = props;
  const [apelido, setApelido] = useState(voce?.apelido ?? "");
  const { formulario, enviando, erros, enviar } = useEnvio<"apelido">();

  async function aoEnviar(evento: FormEvent) {
    evento.preventDefault();
    const deuCerto = await enviar({
      validar: () => ({ apelido: validarApelido(apelido) }),
      acao: () => entrarNoRanking(apelido.trim()),
      campoDoErro: { NICKNAME_TAKEN: "apelido", VALIDATION_ERROR: "apelido" },
    });
    if (deuCerto) aoMudar();
  }

  async function aoSair() {
    if (await enviar({ validar: () => ({}), acao: sairDoRanking })) aoMudar();
  }

  return (
    <section className="cartao" aria-labelledby="titulo-participar">
      <h2 id="titulo-participar">{voce ? "Sua participação" : "Quer participar?"}</h2>
      <p>{voce ? resumo(voce) : "Escolha um apelido. Os outros veem só ele e o seu XP, nunca seu nome ou e-mail."}</p>
      <form ref={formulario} method="post" noValidate className="formulario" onSubmit={aoEnviar}>
        {erros.geral && <Aviso tipo="erro">{erros.geral}</Aviso>}
        <Campo
          rotulo="Apelido"
          name="apelido"
          autoComplete="off"
          maxLength={20}
          dica="De 3 a 20 letras ou números. Evite seu nome completo."
          valor={apelido}
          aoMudar={setApelido}
          erro={erros.apelido}
          required
        />
        <div className="acoes">
          <Botao type="submit" ocupado={enviando ? "Salvando..." : null}>
            {voce ? "Trocar apelido" : "Entrar no ranking"}
          </Botao>
          {voce && (
            <Botao variante="secundario" onClick={() => void aoSair()}>
              Sair do ranking
            </Botao>
          )}
        </div>
      </form>
    </section>
  );
}

function resumo({ apelido, xp, posicao }: NonNullable<DadosDoRanking["voce"]>): string {
  if (posicao === null) return `Você participa como ${apelido}. Faça uma lição para pontuar.`;
  return `Você participa como ${apelido} e está em ${posicao}º lugar, com ${xp} XP.`;
}

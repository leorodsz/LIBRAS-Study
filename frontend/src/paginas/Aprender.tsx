import { Link } from "react-router";
import type { Progresso } from "../api/aprendizado";
import { montarTrilha, sinaisParaRevisar, type SituacaoDaLicao } from "../aprender/trilha";
import { useTrilha } from "../aprender/useTrilha";
import { Carregando } from "../componentes/Carregando";
import { FalhaAoCarregar } from "../componentes/FalhaAoCarregar";
import { useTitulo } from "../componentes/useTitulo";
import type { Licao } from "../api/aprendizado";

export function Aprender() {
  useTitulo("Aprender");
  const { carga, recarregar } = useTrilha();
  if (carga.situacao === "carregando") return <Carregando texto="Abrindo sua trilha..." />;
  if (carga.situacao === "falhou") {
    return <FalhaAoCarregar mensagem={carga.mensagem} aoTentarDeNovo={recarregar} />;
  }

  const { licoes, progresso } = carga.dados;
  const unidades = montarTrilha(licoes, progresso?.licoesConcluidas ?? []);

  return (
    <div className="pagina pagina--media">
      <h1>Aprender</h1>
      <p className="chamada">
        Uma lição por vez, das primeiras letras até soletrar nomes. Os sinais ainda não foram
        revisados por pessoas fluentes em LIBRAS.
      </p>

      {progresso ? <Placar progresso={progresso} /> : <ConviteParaConta />}

      {unidades.map((unidade, i) => (
        <section key={unidade.titulo} className="unidade" aria-labelledby={`unidade-${i}`}>
          <h2 id={`unidade-${i}`}>{unidade.titulo}</h2>
          <ol className="licoes">
            {unidade.licoes.map(({ licao, situacao }) => (
              <li key={licao.id}>
                <CartaoDaLicao licao={licao} situacao={situacao} comConta={progresso !== null} />
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

function Placar({ progresso }: { progresso: Progresso }) {
  const { diasSeguidos, praticouHoje } = progresso;
  const revisar = sinaisParaRevisar(progresso);
  return (
    <section className="placar" aria-label="Seu progresso">
      <dl className="placar__numeros">
        <div>
          <dt>{diasSeguidos === 1 ? "dia seguido" : "dias seguidos"}</dt>
          <dd>{diasSeguidos}</dd>
        </div>
        <div>
          <dt>XP nesta semana</dt>
          <dd>{progresso.xpSemana}</dd>
        </div>
        <div>
          <dt>XP no total</dt>
          <dd>{progresso.xp}</dd>
        </div>
      </dl>
      {diasSeguidos > 0 && !praticouHoje && (
        <p>Faça uma lição hoje para manter seus dias seguidos.</p>
      )}
      {revisar.length > 0 && (
        <p>
          Vale revisar:{" "}
          {revisar.map((sinal, i) => (
            <span key={sinal.id}>
              {i > 0 && ", "}
              <Link to={`/praticar?sinal=${sinal.id}`}>
                {sinal.tipo === "letra" ? `letra ${sinal.rotulo}` : sinal.rotulo}
              </Link>
            </span>
          ))}
        </p>
      )}
      <Link className="botao botao--secundario" to="/ranking">
        Ver ranking da semana
      </Link>
    </section>
  );
}

function ConviteParaConta() {
  return (
    <section className="placar" aria-label="Conta">
      <p>
        Você pode fazer a primeira lição agora. Para guardar seu progresso e liberar as próximas,
        crie uma conta.
      </p>
      <div className="acoes">
        <Link className="botao botao--principal" to="/cadastro">
          Criar conta grátis
        </Link>
        <Link className="botao botao--secundario" to="/entrar" state={{ voltarPara: "/aprender" }}>
          Já tenho conta
        </Link>
      </div>
    </section>
  );
}

const TEXTO_DA_SITUACAO: Record<SituacaoDaLicao, string> = {
  concluida: "Concluída. Refazer vale 5 XP.",
  atual: "",
  bloqueada: "Bloqueada. Conclua a lição anterior.",
};

function CartaoDaLicao(props: { licao: Licao; situacao: SituacaoDaLicao; comConta: boolean }) {
  const { licao, situacao, comConta } = props;
  const conteudo = (
    <>
      <span className="licao__marca" aria-hidden="true">
        {situacao === "concluida" ? "✓" : situacao === "atual" ? "▶" : "•"}
      </span>
      <span className="licao__texto">
        <strong>{licao.titulo}</strong>
        <span>{licao.descricao}</span>
        <span className="licao__situacao">
          {situacao === "atual" ? `Vale ${licao.xp} XP.` : null}
          {situacao === "bloqueada" && !comConta
            ? "Crie uma conta para continuar daqui."
            : TEXTO_DA_SITUACAO[situacao]}
        </span>
      </span>
    </>
  );
  const classe = `licao licao--${situacao}`;
  if (situacao === "bloqueada") return <div className={classe}>{conteudo}</div>;
  return (
    <Link className={classe} to={`/aprender/${licao.id}`}>
      {conteudo}
    </Link>
  );
}

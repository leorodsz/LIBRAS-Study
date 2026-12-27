import { Link } from "react-router";
import type { Licao, LicaoConcluida, Resultado } from "../api/aprendizado";
import { Aviso } from "../componentes/Aviso";
import { Botao } from "../componentes/Botao";
import { TituloDoExercicio } from "./TituloDoExercicio";

export type Gravacao =
  | { situacao: "salvando" }
  | { situacao: "semConta" }
  | { situacao: "salva"; conclusao: LicaoConcluida }
  | { situacao: "falhou"; mensagem: string };

interface Props {
  resultados: Resultado[];
  gravacao: Gravacao;
  proxima: Licao | null;
  aoSalvarDeNovo: () => void;
}

export function FimDaLicao({ resultados, gravacao, proxima, aoSalvarDeNovo }: Props) {
  const acertos = resultados.filter(({ acertou }) => acertou).length;
  return (
    <div className="pagina pagina--estreita fim">
      <h1>Lição concluída</h1>
      <TituloDoExercicio>
        Você acertou {acertos} de {resultados.length} na primeira tentativa
      </TituloDoExercicio>
      <ResultadoSalvo
        gravacao={gravacao}
        proxima={proxima}
        aoSalvarDeNovo={aoSalvarDeNovo}
      />
    </div>
  );
}

function ResultadoSalvo({ gravacao, proxima, aoSalvarDeNovo }: Omit<Props, "resultados">) {
  switch (gravacao.situacao) {
    case "salvando":
      return <p role="status">Salvando seu progresso...</p>;
    case "semConta":
      return (
        <>
          <p>
            Este resultado não ficou guardado. Crie uma conta para salvar seu progresso e abrir a
            próxima lição.
          </p>
          <div className="acoes">
            <Link className="botao botao--principal" to="/cadastro">
              Criar conta grátis
            </Link>
            <Link className="botao botao--secundario" to="/aprender">
              Voltar à trilha
            </Link>
          </div>
        </>
      );
    case "falhou":
      return (
        <>
          <Aviso tipo="erro">Seu progresso ainda não foi salvo. {gravacao.mensagem}</Aviso>
          <div className="acoes">
            <Botao onClick={aoSalvarDeNovo}>Tentar salvar de novo</Botao>
            <Link className="botao botao--secundario" to="/aprender">
              Sair sem salvar
            </Link>
          </div>
        </>
      );
    case "salva": {
      const { xpGanho, progresso } = gravacao.conclusao;
      const dias = progresso.diasSeguidos;
      return (
        <>
          <div className="fim__ganho" role="status">
            <p className="fim__xp">+{xpGanho} XP</p>
            <p>
              {xpGanho === 0 && "Você já chegou ao limite de XP por repetição hoje. "}
              {dias === 1 ? "Primeiro dia da sua sequência." : `${dias} dias seguidos.`}
            </p>
          </div>
          <div className="acoes">
            {proxima ? (
              <Link className="botao botao--principal" to={`/aprender/${proxima.id}`}>
                Próxima: {proxima.titulo}
              </Link>
            ) : (
              <p>Você chegou ao fim da trilha. Novas lições vêm aí.</p>
            )}
            <Link className="botao botao--secundario" to="/aprender">
              Voltar à trilha
            </Link>
          </div>
        </>
      );
    }
  }
}

import { useState } from "react";
import { Link, useParams } from "react-router";
import {
  concluirLicao,
  type Licao as DadosDaLicao,
  type LicaoConcluida,
  type Resultado,
} from "../api/aprendizado";
import { ErroApi } from "../api/erros";
import { andar, comecar, terminou, type Acao } from "../aprender/andamento";
import { ApresentacaoDoSinal } from "../aprender/ApresentacaoDoSinal";
import { montarExercicios, usaCamera, type Exercicio } from "../aprender/exercicios";
import { ExercicioNaCamera } from "../aprender/ExercicioNaCamera";
import { FimDaLicao, type Gravacao } from "../aprender/FimDaLicao";
import { PerguntaDaLicao } from "../aprender/PerguntaDaLicao";
import { montarTrilha, proximaLicao } from "../aprender/trilha";
import { useTrilha } from "../aprender/useTrilha";
import { Carregando } from "../componentes/Carregando";
import { FalhaAoCarregar } from "../componentes/FalhaAoCarregar";
import { useTitulo } from "../componentes/useTitulo";
import { NaoEncontrada } from "./NaoEncontrada";

export function Licao() {
  const { id = "" } = useParams();
  // Uma lição já aberta fica como está, mesmo que o login termine no meio dela.
  const [aberta, setAberta] = useState<Preparada | null>(null);
  const { carga, recarregar } = useTrilha(id);

  if (aberta?.licao.id === id) {
    return <LicaoEmAndamento key={id} {...aberta} />;
  }
  if (carga.situacao === "carregando") return <Carregando texto="Preparando a lição..." />;
  if (carga.situacao === "falhou") {
    return <FalhaAoCarregar mensagem={carga.mensagem} aoTentarDeNovo={recarregar} />;
  }

  const { licoes, progresso } = carga.dados;
  const item = montarTrilha(licoes, progresso?.licoesConcluidas ?? [])
    .flatMap((unidade) => unidade.licoes)
    .find(({ licao }) => licao.id === id);
  if (!item) return <NaoEncontrada />;
  if (item.situacao === "bloqueada") return <LicaoBloqueada comConta={progresso !== null} />;

  return (
    <Preparacao
      licao={item.licao}
      licoes={licoes}
      comConta={progresso !== null}
      aoComecar={setAberta}
    />
  );
}

interface Preparada {
  licao: DadosDaLicao;
  licoes: DadosDaLicao[];
  exercicios: Exercicio[];
  comConta: boolean;
}

function Preparacao(props: {
  licao: DadosDaLicao;
  licoes: DadosDaLicao[];
  comConta: boolean;
  aoComecar: (preparada: Preparada) => void;
}) {
  const { licao, licoes, comConta, aoComecar } = props;
  useTitulo(licao.titulo);
  const [desatualizado, setDesatualizado] = useState(false);

  function clicarEmComecar() {
    const exercicios = montarExercicios(licao, licoes);
    if (exercicios) aoComecar({ licao, licoes, exercicios, comConta });
    else setDesatualizado(true);
  }

  return (
    <div className="pagina pagina--estreita">
      <h1>{licao.titulo}</h1>
      <p className="chamada">{licao.descricao}</p>
      <p>
        Primeiro, algumas perguntas. Depois, você faz os sinais na câmera. Quem não puder usar a
        câmera agora consegue terminar só com perguntas.
      </p>
      {desatualizado && (
        <p role="alert">Esta lição tem conteúdo novo. Recarregue a página para abrir.</p>
      )}
      <div className="acoes">
        <button type="button" className="botao botao--principal" onClick={clicarEmComecar}>
          Começar
        </button>
        <Link className="botao botao--secundario" to="/aprender">
          Voltar à trilha
        </Link>
      </div>
    </div>
  );
}

function LicaoEmAndamento({ licao, licoes, exercicios, comConta }: Preparada) {
  useTitulo(licao.titulo);
  const [andamento, setAndamento] = useState(() => comecar(exercicios));
  const [gravacao, setGravacao] = useState<Gravacao>({ situacao: "salvando" });
  const { passos, posicao, resultados } = andamento;

  async function salvar(resultados: Resultado[]) {
    if (!comConta) return setGravacao({ situacao: "semConta" });
    setGravacao({ situacao: "salvando" });
    try {
      const conclusao: LicaoConcluida = await concluirLicao(licao.id, resultados);
      setGravacao({ situacao: "salva", conclusao });
    } catch (erro) {
      const mensagem = erro instanceof ErroApi ? erro.message : "Algo deu errado. Tente de novo.";
      setGravacao({ situacao: "falhou", mensagem });
    }
  }

  function agir(acao: Acao) {
    const depois = andar(andamento, acao);
    setAndamento(depois);
    // Salva aqui, e não num efeito, para nunca enviar a mesma lição duas vezes.
    if (terminou(depois)) void salvar(depois.resultados);
  }

  const passo = passos[posicao];
  if (!passo) {
    return (
      <FimDaLicao
        resultados={resultados}
        gravacao={gravacao}
        proxima={proximaLicao(licoes, licao.id)}
        aoSalvarDeNovo={() => void salvar(resultados)}
      />
    );
  }

  const { exercicio } = passo;
  return (
    <div className={`pagina ${usaCamera(exercicio) ? "" : "pagina--estreita"}`}>
      <div className="licao-topo">
        <h1>{licao.titulo}</h1>
        <Link to="/aprender">Sair da lição</Link>
      </div>
      <progress
        className="andamento"
        value={posicao}
        max={passos.length}
        aria-label={`Exercício ${posicao + 1} de ${passos.length}`}
      />
      {usaCamera(exercicio) ? (
        <ExercicioNaCamera
          exercicio={exercicio}
          aoTerminar={(acertou, resultados) => agir({ tipo: "terminar", acertou, resultados })}
          aoDesistirDaCamera={() => agir({ tipo: "semCamera", licoes })}
        />
      ) : exercicio.tipo === "conhecer" ? (
        <ApresentacaoDoSinal
          key={posicao}
          sinal={exercicio.sinal}
          aoTerminar={() => agir({ tipo: "terminar", acertou: true })}
        />
      ) : (
        <PerguntaDaLicao
          key={posicao}
          pergunta={exercicio}
          aoTerminar={(acertou) => agir({ tipo: "terminar", acertou })}
        />
      )}
    </div>
  );
}

function LicaoBloqueada({ comConta }: { comConta: boolean }) {
  useTitulo("Lição bloqueada");
  return (
    <div className="pagina pagina--estreita">
      <h1>Esta lição ainda está bloqueada</h1>
      <p>
        {comConta
          ? "Conclua a lição anterior da trilha para liberar esta."
          : "Sem conta, dá para fazer só a primeira lição. Entre ou crie uma conta para continuar."}
      </p>
      <Link className="botao botao--principal" to="/aprender">
        Ir para a trilha
      </Link>
    </div>
  );
}

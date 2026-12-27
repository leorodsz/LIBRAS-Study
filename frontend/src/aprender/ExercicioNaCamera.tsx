import { useCallback, useEffect, useState } from "react";
import type { Resultado } from "../api/aprendizado";
import { Botao } from "../componentes/Botao";
import { PainelDaCamera } from "../pratica/PainelDaCamera";
import { montarRetorno, type Retorno } from "../pratica/mensagens";
import type { Sinal } from "../pratica/reconhecimento/sinais";
import { usePratica, type Percepcao } from "../pratica/usePratica";
import type { ExercicioDeCamera } from "./exercicios";

interface Props {
  exercicio: ExercicioDeCamera;
  aoTerminar: (acertou: boolean, resultados: Resultado[]) => void;
  aoDesistirDaCamera: () => void;
}

/** Tempo para ler "Isso!" antes de seguir. Com a mão no ar, clicar seria ruim. */
const PAUSA_DEPOIS_DO_ACERTO_MS = 1300;

/**
 * Exercícios feitos com a mão. O componente continua montado de um exercício para
 * o outro: assim a câmera liga uma vez só.
 */
export function ExercicioNaCamera({ exercicio, aoTerminar, aoDesistirDaCamera }: Props) {
  // O que já foi feito, sinal a sinal. Vale só para o exercício em que foi anotado.
  const [anotado, setAnotado] = useState<{ exercicio: ExercicioDeCamera; feitos: boolean[] }>({
    exercicio,
    feitos: [],
  });
  const feitos = anotado.exercicio === exercicio ? anotado.feitos : SEM_NADA;
  const sinais = sinaisEmOrdem(exercicio);
  const completo = feitos.length >= sinais.length;
  const alvo = sinais[Math.min(feitos.length, sinais.length - 1)]!;

  const anotar = useCallback(
    (acertou: boolean, percebido?: Percepcao) =>
      setAnotado((antes) => {
        const feitos = antes.exercicio === exercicio ? antes.feitos : SEM_NADA;
        const esperado = sinaisEmOrdem(exercicio)[feitos.length];
        // Uma leitura só conta se for do sinal que está sendo pedido agora.
        if (!esperado || (percebido !== undefined && percebido !== esperado.id)) return antes;
        return { exercicio, feitos: [...feitos, acertou] };
      }),
    [exercicio],
  );
  const aoPerceber = useCallback((percepcao: Percepcao) => anotar(true, percepcao), [anotar]);
  const pratica = usePratica(alvo, aoPerceber);

  useEffect(() => {
    if (!completo) return;
    const resultados = feitos.map((acertou, i) => ({
      sinal: sinaisEmOrdem(exercicio)[i]!.id,
      acertou,
    }));
    const espera = feitos.at(-1) ? PAUSA_DEPOIS_DO_ACERTO_MS : 0;
    const relogio = setTimeout(() => aoTerminar(feitos.every(Boolean), resultados), espera);
    return () => clearTimeout(relogio);
  }, [completo, feitos, exercicio, aoTerminar]);

  const retorno: Retorno =
    completo && feitos.at(-1)
      ? { tom: "acerto", titulo: "Isso!", detalhe: "Vamos para o próximo." }
      : montarRetorno(pratica.etapa, pratica.percepcao, alvo, pratica.dica);

  return (
    <div className="pratica__area">
      <Pedido exercicio={exercicio} alvo={alvo} feitos={feitos} />
      <PainelDaCamera
        pratica={pratica}
        retorno={retorno}
        outraOpcao={
          <Botao variante="secundario" onClick={aoDesistirDaCamera}>
            Continuar sem câmera
          </Botao>
        }
        acoes={
          <Botao variante="secundario" onClick={() => anotar(false)}>
            Pular este sinal
          </Botao>
        }
      />
      <p className="pratica__nota">
        O reconhecimento é experimental. Se ele não entender um sinal que você fez certo, pule.
      </p>
    </div>
  );
}

const SEM_NADA: boolean[] = [];

function sinaisEmOrdem(exercicio: ExercicioDeCamera): Sinal[] {
  return exercicio.tipo === "soletrar" ? exercicio.palavra.sinais : [exercicio.sinal];
}

function Pedido(props: { exercicio: ExercicioDeCamera; alvo: Sinal; feitos: boolean[] }) {
  const { exercicio, alvo, feitos } = props;
  // Guarda para qual sinal a pessoa pediu ajuda: no próximo, o desenho some de novo.
  const [ajuda, setAjuda] = useState<string | null>(null);
  const vez = `${exercicio.tipo}-${feitos.length}-${alvo.id}`;
  const mostrar = (exercicio.tipo === "fazer" && exercicio.mostrarDesenho) || ajuda === vez;

  return (
    <section className="alvo alvo--licao" aria-label="Sinal para fazer">
      {mostrar && <img src={alvo.desenho} alt={`Desenho de como fazer ${alvo.nome}`} />}
      <div>
        {exercicio.tipo === "soletrar" ? (
          <>
            <h2>Soletre {exercicio.palavra.texto}</h2>
            <ol className="soletrar">
              {exercicio.palavra.sinais.map((sinal, i) => (
                <li
                  key={i}
                  className={i < feitos.length ? (feitos[i] ? "soletrar__feita" : "soletrar__pulada") : ""}
                  aria-current={i === feitos.length ? "step" : undefined}
                >
                  {sinal.rotulo}
                </li>
              ))}
            </ol>
          </>
        ) : (
          <h2>
            Faça {alvo.nome}
            {!exercicio.mostrarDesenho && ", agora sem olhar"}
          </h2>
        )}
        {mostrar ? (
          <p>{alvo.comoFazer}</p>
        ) : (
          <Botao variante="secundario" onClick={() => setAjuda(vez)}>
            Ver o desenho
          </Botao>
        )}
      </div>
    </section>
  );
}

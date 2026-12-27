import { Botao } from "../componentes/Botao";
import type { Sinal } from "../pratica/reconhecimento/sinais";
import { TituloDoExercicio } from "./TituloDoExercicio";

export function ApresentacaoDoSinal(props: { sinal: Sinal; aoTerminar: () => void }) {
  const { sinal, aoTerminar } = props;
  return (
    <div className="exercicio">
      <TituloDoExercicio>
        {sinal.tipo === "letra" ? "Letra nova: " : "Gesto novo: "}
        {sinal.rotulo}
      </TituloDoExercicio>
      <div className="ilustracao">
        <img src={sinal.desenho} alt={`Desenho de como fazer ${sinal.nome}`} />
      </div>
      <p>{sinal.comoFazer} Tente fazer com a sua mão antes de continuar.</p>
      <Botao onClick={aoTerminar}>Continuar</Botao>
    </div>
  );
}

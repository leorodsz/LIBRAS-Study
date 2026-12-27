import { useState } from "react";
import { useSearchParams } from "react-router";
import { Botao } from "../componentes/Botao";
import { useTitulo } from "../componentes/useTitulo";
import { PainelDaCamera } from "../pratica/PainelDaCamera";
import { montarRetorno } from "../pratica/mensagens";
import { GESTOS, LETRAS, SINAIS, type Sinal } from "../pratica/reconhecimento/sinais";
import { usePratica } from "../pratica/usePratica";

export function Pratica() {
  useTitulo("Praticar");
  // A trilha manda para cá com ?sinal=... quando há um sinal para revisar.
  const [parametros] = useSearchParams();
  const [alvo, setAlvo] = useState<Sinal>(
    () => SINAIS.find((sinal) => sinal.id === parametros.get("sinal")) ?? SINAIS[0]!,
  );
  const pratica = usePratica(alvo);
  const retorno = montarRetorno(pratica.etapa, pratica.percepcao, alvo, pratica.dica);

  function irParaProximo() {
    const posicao = SINAIS.indexOf(alvo);
    setAlvo(SINAIS[(posicao + 1) % SINAIS.length]!);
  }

  return (
    <div className="pagina pratica">
      <h1>Praticar</h1>
      <p className="pratica__nota">
        <strong>Experimental.</strong> O reconhecimento cobre só {LETRAS.length} letras (
        {LETRAS.map((letra) => letra.rotulo).join(", ")}) e {GESTOS.length} gestos, e pode errar. Os
        sinais ainda não foram revisados por pessoas fluentes em LIBRAS.
      </p>

      <div className="pratica__area">
        <section className="alvo" aria-label="Sinal para treinar">
          <img src={alvo.desenho} alt={`Desenho de como fazer ${alvo.nome}`} />
          <div>
            <h2>
              {alvo.tipo === "letra" ? "Letra" : "Gesto"} <span>{alvo.rotulo}</span>
            </h2>
            <p>{alvo.comoFazer}</p>
            <Botao variante="secundario" onClick={irParaProximo}>
              Próximo sinal
            </Botao>
          </div>
        </section>

        <PainelDaCamera pratica={pratica} retorno={retorno} />
      </div>

      <EscolhaDoSinal alvo={alvo} aoEscolher={setAlvo} />
    </div>
  );
}

function EscolhaDoSinal(props: { alvo: Sinal; aoEscolher: (sinal: Sinal) => void }) {
  return (
    <fieldset className="escolha">
      <legend>Escolha o que treinar</legend>
      <div className="escolha__opcoes">
        {SINAIS.map((sinal) => (
          <label key={sinal.id} className="escolha__opcao">
            <input
              type="radio"
              name="sinal"
              checked={sinal === props.alvo}
              onChange={() => props.aoEscolher(sinal)}
            />
            <span className="escolha__cartao">
              <img src={sinal.desenho} alt="" />
              {sinal.rotulo}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

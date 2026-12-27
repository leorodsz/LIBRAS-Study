import { useState } from "react";
import { Botao } from "../componentes/Botao";
import { useTitulo } from "../componentes/useTitulo";
import { TEXTO_DE_FALHA, montarRetorno } from "../pratica/mensagens";
import { GESTOS, LETRAS, SINAIS, type Sinal } from "../pratica/reconhecimento/sinais";
import { usePratica } from "../pratica/usePratica";

export function Pratica() {
  useTitulo("Praticar");
  const [alvo, setAlvo] = useState<Sinal>(SINAIS[0]!);
  const { video, canvas, etapa, percepcao, falha, ligar, desligar } = usePratica();
  const retorno = montarRetorno(etapa, percepcao, alvo);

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

        <section className="camera" aria-label="Câmera">
          <div className={`camera__quadro camera__quadro--${retorno.tom}`}>
            {/* O vídeo só mostra a própria câmera, sem som: não há o que legendar. */}
            <video ref={video} className="camera__imagem" muted playsInline aria-hidden="true" />
            <canvas ref={canvas} className="camera__imagem" aria-hidden="true" />
            {etapa === "desligada" && (
              <div className="camera__convite">
                {falha ? (
                  <div role="alert">
                    <h2>{TEXTO_DE_FALHA[falha].titulo}</h2>
                    <p>{TEXTO_DE_FALHA[falha].comoResolver}</p>
                  </div>
                ) : (
                  <>
                    <h2>O vídeo fica só com você</h2>
                    <p>
                      A imagem é analisada aqui no navegador. Ela não é enviada nem gravada. Na
                      primeira vez, o site baixa cerca de 20 MB para reconhecer a mão.
                    </p>
                  </>
                )}
                <Botao onClick={ligar}>{falha ? "Tentar de novo" : "Ligar câmera"}</Botao>
              </div>
            )}
          </div>
          <div className={`retorno retorno--${retorno.tom}`}>
            <div role="status">
              <p className="retorno__titulo">{retorno.titulo}</p>
              <p>{retorno.detalhe}</p>
            </div>
            {etapa !== "desligada" && (
              <Botao variante="secundario" onClick={desligar}>
                Desligar câmera
              </Botao>
            )}
          </div>
        </section>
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

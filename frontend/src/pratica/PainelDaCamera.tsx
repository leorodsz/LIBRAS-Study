import type { ReactNode } from "react";
import { Botao } from "../componentes/Botao";
import { TEXTO_DE_FALHA, type Retorno } from "./mensagens";
import type { PraticaComCamera } from "./usePratica";

interface Props {
  pratica: PraticaComCamera;
  retorno: Retorno;
  /** Botões extras no convite para ligar a câmera. */
  outraOpcao?: ReactNode;
  /** Troca o botão "Desligar câmera" por outras ações. */
  acoes?: ReactNode;
}

/** O quadro da câmera com o retorno em texto logo abaixo. */
export function PainelDaCamera({ pratica, retorno, outraOpcao, acoes }: Props) {
  const { video, canvas, etapa, falha, ligar, desligar } = pratica;
  return (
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
                  A imagem é analisada aqui no navegador. Ela não é enviada nem gravada. Na primeira
                  vez, o site baixa cerca de 20 MB para reconhecer a mão.
                </p>
              </>
            )}
            <Botao onClick={ligar}>{falha ? "Tentar de novo" : "Ligar câmera"}</Botao>
            {outraOpcao}
          </div>
        )}
      </div>
      <div className={`retorno retorno--${retorno.tom}`}>
        <div role="status">
          <p className="retorno__titulo">{retorno.titulo}</p>
          <p>{retorno.detalhe}</p>
        </div>
        {etapa !== "desligada" &&
          (acoes ?? (
            <Botao variante="secundario" onClick={desligar}>
              Desligar câmera
            </Botao>
          ))}
      </div>
    </section>
  );
}

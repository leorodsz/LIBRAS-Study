import { useCallback, useEffect, useRef, useState } from "react";
import type { CodigoDeFalha } from "./camera";
import { desenharMao } from "./desenharMao";
import { criarEstabilizador } from "./estabilizar";
import { iniciarPratica } from "./iniciarPratica";
import type { IdDoSinal } from "./reconhecimento/sinais";
import type { Leitura } from "./reconhecimento/tipos";

export type Etapa = "desligada" | "pedindoCamera" | "carregandoModelo" | "ligada";

/** O que a câmera está vendo agora, já sem oscilações. */
export type Percepcao = "semMao" | "maoSemSinal" | IdDoSinal;

const LEITURAS_PARA_CONFIRMAR = 4;

function interpretar(leitura: Leitura): Percepcao {
  if (!leitura.pontos) return "semMao";
  return leitura.sinal ?? "maoSemSinal";
}

/** Liga o ciclo da câmera (iniciarPratica) à tela e o desliga ao sair dela. */
export function usePratica() {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const parar = useRef<(() => void) | null>(null);
  const [etapa, setEtapa] = useState<Etapa>("desligada");
  const [percepcao, setPercepcao] = useState<Percepcao>("semMao");
  const [falha, setFalha] = useState<CodigoDeFalha | null>(null);

  const desligar = useCallback(() => {
    parar.current?.();
    parar.current = null;
    if (canvas.current) desenharMao(canvas.current, null);
    setEtapa("desligada");
    setPercepcao("semMao");
  }, []);

  const ligar = useCallback(() => {
    if (parar.current || !video.current) return;
    const estabilizar = criarEstabilizador<Percepcao>("semMao", LEITURAS_PARA_CONFIRMAR);
    setFalha(null);
    setEtapa("pedindoCamera");
    parar.current = iniciarPratica({
      video: video.current,
      aoMudarEtapa: setEtapa,
      aoLer(leitura) {
        if (canvas.current && video.current) {
          canvas.current.width = video.current.videoWidth;
          canvas.current.height = video.current.videoHeight;
          desenharMao(canvas.current, leitura.pontos);
        }
        setPercepcao(estabilizar(interpretar(leitura)));
      },
      aoFalhar({ codigo }) {
        desligar();
        setFalha(codigo);
      },
    });
  }, [desligar]);

  // Ao sair da tela: para o ciclo, desliga a câmera e libera o detector.
  useEffect(
    () => () => {
      parar.current?.();
      parar.current = null;
    },
    [],
  );

  return { video, canvas, etapa, percepcao, falha, ligar, desligar };
}

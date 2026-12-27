import { useCallback, useEffect, useRef, useState } from "react";
import type { CodigoDeFalha } from "./camera";
import { desenharMao } from "./desenharMao";
import { criarEstabilizador } from "./estabilizar";
import { iniciarPratica } from "./iniciarPratica";
import { dicaPara } from "./reconhecimento/dicas";
import type { IdDoSinal, Sinal } from "./reconhecimento/sinais";
import type { Leitura } from "./reconhecimento/tipos";

export type Etapa = "desligada" | "pedindoCamera" | "carregandoModelo" | "ligada";

/** O que a câmera está vendo agora, já sem oscilações. */
export type Percepcao = "semMao" | "maoSemSinal" | IdDoSinal;

const LEITURAS_PARA_CONFIRMAR = 4;

function interpretar(leitura: Leitura): Percepcao {
  if (!leitura.pontos) return "semMao";
  return leitura.sinal ?? "maoSemSinal";
}

export type PraticaComCamera = ReturnType<typeof usePratica>;

/**
 * Liga o ciclo da câmera (iniciarPratica) à tela e o desliga ao sair dela.
 * `alvo` é o sinal que a pessoa está tentando fazer agora, para dar a dica.
 * `aoPerceber` recebe o que a câmera vê, já sem oscilações, a cada leitura.
 */
export function usePratica(alvo: Sinal, aoPerceber?: (percepcao: Percepcao) => void) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const parar = useRef<(() => void) | null>(null);
  const [etapa, setEtapa] = useState<Etapa>("desligada");
  const [percepcao, setPercepcao] = useState<Percepcao>("semMao");
  const [falha, setFalha] = useState<CodigoDeFalha | null>(null);
  // No formato "sinal:texto". Ao trocar de sinal, a dica do anterior não vale mais.
  const [dica, setDica] = useState("");
  // O ciclo da câmera dura mais que uma renderização: lê daqui os valores atuais.
  const atual = useRef({ alvo, aoPerceber });
  useEffect(() => {
    atual.current = { alvo, aoPerceber };
  }, [alvo, aoPerceber]);

  const desligar = useCallback(() => {
    parar.current?.();
    parar.current = null;
    if (canvas.current) desenharMao(canvas.current, null);
    setEtapa("desligada");
    setPercepcao("semMao");
    setDica("");
  }, []);

  const ligar = useCallback(() => {
    if (parar.current || !video.current) return;
    const estabilizar = criarEstabilizador<Percepcao>("semMao", LEITURAS_PARA_CONFIRMAR);
    const estabilizarDica = criarEstabilizador("", LEITURAS_PARA_CONFIRMAR);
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
        const percebido = estabilizar(interpretar(leitura));
        const { alvo, aoPerceber } = atual.current;
        const texto = leitura.pontos ? (dicaPara(leitura.pontos, alvo) ?? "") : "";
        setPercepcao(percebido);
        setDica(estabilizarDica(`${alvo.id}:${texto}`));
        aoPerceber?.(percebido);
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

  return {
    video,
    canvas,
    etapa,
    percepcao,
    dica: dica.startsWith(`${alvo.id}:`) ? dica.slice(alvo.id.length + 1) : "",
    falha,
    ligar,
    desligar,
  };
}

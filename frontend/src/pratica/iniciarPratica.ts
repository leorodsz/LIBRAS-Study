import { FalhaNaPratica, abrirCamera, fecharCamera } from "./camera";
import { criarReconhecedor } from "./reconhecimento";
import type { Leitura, Reconhecedor } from "./reconhecimento/tipos";

// Umas 12 análises por segundo bastam para dar retorno e poupam bateria.
const INTERVALO_ENTRE_ANALISES_MS = 80;

export interface OpcoesDaPratica {
  video: HTMLVideoElement;
  aoMudarEtapa: (etapa: "carregandoModelo" | "ligada") => void;
  aoLer: (leitura: Leitura) => void;
  aoFalhar: (falha: FalhaNaPratica) => void;
}

/**
 * Liga a câmera, carrega o reconhecimento e analisa o vídeo em repetição.
 * Devolve a função que desliga tudo. Ela pode ser chamada a qualquer momento,
 * mesmo com a permissão da câmera ou o modelo ainda pendentes, e mais de uma vez.
 */
export function iniciarPratica(opcoes: OpcoesDaPratica): () => void {
  const { video, aoMudarEtapa, aoLer, aoFalhar } = opcoes;
  const encerramento = new AbortController();
  const encerrada = () => encerramento.signal.aborted;
  let fluxo: MediaStream | null = null;
  let reconhecedor: Reconhecedor | null = null;
  let quadro = 0;

  function parar() {
    encerramento.abort();
    cancelAnimationFrame(quadro);
    if (fluxo) fecharCamera(fluxo);
    reconhecedor?.liberar();
    fluxo = null;
    reconhecedor = null;
    video.srcObject = null;
  }

  function falhar(erro: unknown) {
    if (encerrada()) return;
    parar();
    const falha =
      erro instanceof FalhaNaPratica ? erro : new FalhaNaPratica("FALHA_DESCONHECIDA", erro);
    // Em desenvolvimento, mostra a causa técnica. No site publicado, não.
    // eslint-disable-next-line no-console
    if (import.meta.env.DEV) console.warn("Prática interrompida:", falha.codigo, falha.cause);
    aoFalhar(falha);
  }

  async function ligarCamera() {
    const aberta = await abrirCamera();
    // A pessoa pode ter saído da tela enquanto o navegador pedia a permissão.
    if (encerrada()) return fecharCamera(aberta);
    fluxo = aberta;
    for (const faixa of aberta.getVideoTracks()) {
      // Câmera desconectada ou permissão retirada no meio do uso.
      faixa.addEventListener("ended", () => falhar(new FalhaNaPratica("CAMERA_INTERROMPIDA")));
    }
    video.srcObject = aberta;
    await video.play();
  }

  async function carregarReconhecedor() {
    let novo: Reconhecedor;
    try {
      novo = await criarReconhecedor(encerramento.signal);
    } catch (erro) {
      throw new FalhaNaPratica("RECONHECIMENTO_INDISPONIVEL", erro);
    }
    if (encerrada()) return novo.liberar();
    reconhecedor = novo;
  }

  let ultimaAnalise = -Infinity;
  let ultimoInstanteDoVideo = -1;
  function repetir(agora: number) {
    if (encerrada() || !reconhecedor) return;
    const imagemNova = video.currentTime !== ultimoInstanteDoVideo;
    const pronto = video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0;
    if (pronto && imagemNova && agora - ultimaAnalise >= INTERVALO_ENTRE_ANALISES_MS) {
      ultimaAnalise = agora;
      ultimoInstanteDoVideo = video.currentTime;
      try {
        aoLer(reconhecedor.analisar(video, agora));
      } catch (erro) {
        falhar(new FalhaNaPratica("RECONHECIMENTO_INDISPONIVEL", erro));
        return;
      }
    }
    quadro = requestAnimationFrame(repetir);
  }

  async function executar() {
    // Primeiro a câmera: se a permissão for negada, não baixamos o modelo à toa.
    await ligarCamera();
    if (encerrada()) return;
    aoMudarEtapa("carregandoModelo");
    await carregarReconhecedor();
    if (encerrada()) return;
    aoMudarEtapa("ligada");
    quadro = requestAnimationFrame(repetir);
  }

  executar().catch(falhar);
  return parar;
}

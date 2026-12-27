export type CodigoDeFalha =
  | "SEM_SUPORTE"
  | "PERMISSAO_NEGADA"
  | "CAMERA_AUSENTE"
  | "CAMERA_EM_USO"
  | "CAMERA_INTERROMPIDA"
  | "RECONHECIMENTO_INDISPONIVEL"
  | "FALHA_DESCONHECIDA";

export class FalhaNaPratica extends Error {
  readonly codigo: CodigoDeFalha;

  constructor(codigo: CodigoDeFalha, causa?: unknown) {
    super(codigo, { cause: causa });
    this.name = "FalhaNaPratica";
    this.codigo = codigo;
  }
}

/** Nomes de erro do getUserMedia, incluindo os de navegadores mais antigos. */
const FALHA_POR_NOME: Record<string, CodigoDeFalha> = {
  NotAllowedError: "PERMISSAO_NEGADA",
  SecurityError: "PERMISSAO_NEGADA",
  PermissionDeniedError: "PERMISSAO_NEGADA",
  NotFoundError: "CAMERA_AUSENTE",
  OverconstrainedError: "CAMERA_AUSENTE",
  DevicesNotFoundError: "CAMERA_AUSENTE",
  NotReadableError: "CAMERA_EM_USO",
  AbortError: "CAMERA_EM_USO",
  TrackStartError: "CAMERA_EM_USO",
};

/** Pede a câmera ao navegador. Só deve ser chamada depois de um clique. */
export async function abrirCamera(): Promise<MediaStream> {
  // mediaDevices não existe em navegador antigo nem em página sem HTTPS.
  const dispositivos = navigator.mediaDevices as MediaDevices | undefined;
  if (!dispositivos?.getUserMedia || typeof WebAssembly === "undefined") {
    throw new FalhaNaPratica("SEM_SUPORTE");
  }
  try {
    return await dispositivos.getUserMedia({
      audio: false,
      video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
    });
  } catch (erro) {
    const nome = erro instanceof Error || erro instanceof DOMException ? erro.name : "";
    throw new FalhaNaPratica(FALHA_POR_NOME[nome] ?? "FALHA_DESCONHECIDA", erro);
  }
}

export function fecharCamera(fluxo: MediaStream): void {
  for (const faixa of fluxo.getTracks()) faixa.stop();
}

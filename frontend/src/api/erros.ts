/** Códigos que a API em Go devolve (ver backend/respond/respond.go). */
export type CodigoDaApi =
  | "INVALID_JSON"
  | "VALIDATION_ERROR"
  | "USER_NOT_FOUND"
  | "EMAIL_ALREADY_EXISTS"
  | "PAYLOAD_TOO_LARGE"
  | "INTERNAL_ERROR"
  | "UNAUTHORIZED"
  | "INVALID_CREDENTIALS"
  | "WRONG_PASSWORD"
  | "TOO_MANY_REQUESTS"
  | "FORBIDDEN_ORIGIN"
  | "LESSON_NOT_FOUND"
  | "LESSON_LOCKED"
  | "NICKNAME_TAKEN";

/** Problemas percebidos aqui no navegador, sem uma resposta válida da API. */
export type CodigoLocal =
  | "SEM_CONEXAO"
  | "TEMPO_ESGOTADO"
  | "CANCELADA"
  | "SERVIDOR_INDISPONIVEL"
  | "RESPOSTA_INESPERADA";

export type CodigoDeErro = CodigoDaApi | CodigoLocal;

const CODIGOS_DA_API: ReadonlySet<string> = new Set<CodigoDaApi>([
  "INVALID_JSON",
  "VALIDATION_ERROR",
  "USER_NOT_FOUND",
  "EMAIL_ALREADY_EXISTS",
  "PAYLOAD_TOO_LARGE",
  "INTERNAL_ERROR",
  "UNAUTHORIZED",
  "INVALID_CREDENTIALS",
  "WRONG_PASSWORD",
  "TOO_MANY_REQUESTS",
  "FORBIDDEN_ORIGIN",
  "LESSON_NOT_FOUND",
  "LESSON_LOCKED",
  "NICKNAME_TAKEN",
]);

export function ehCodigoDaApi(valor: unknown): valor is CodigoDaApi {
  return typeof valor === "string" && CODIGOS_DA_API.has(valor);
}

export const MENSAGENS_LOCAIS: Record<CodigoLocal, string> = {
  SEM_CONEXAO: "Não conseguimos falar com o servidor. Confira sua internet e tente de novo.",
  TEMPO_ESGOTADO: "O servidor demorou demais para responder. Tente de novo em alguns instantes.",
  CANCELADA: "A operação foi cancelada.",
  SERVIDOR_INDISPONIVEL: "O servidor está fora do ar no momento. Tente de novo em alguns minutos.",
  RESPOSTA_INESPERADA: "Recebemos uma resposta inesperada do servidor. Tente de novo.",
};

/** Único tipo de erro que o cliente de API lança. `message` pode ir para a tela. */
export class ErroApi extends Error {
  readonly codigo: CodigoDeErro;
  /** Status HTTP, quando houve resposta. */
  readonly status: number | null;

  constructor(codigo: CodigoDeErro, mensagem: string, status: number | null = null) {
    super(mensagem);
    this.name = "ErroApi";
    this.codigo = codigo;
    this.status = status;
  }
}

export function erroLocal(codigo: CodigoLocal, status: number | null = null): ErroApi {
  return new ErroApi(codigo, MENSAGENS_LOCAIS[codigo], status);
}

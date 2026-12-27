import { URL_DA_API } from "../config";
import { ErroApi, ehCodigoDaApi, erroLocal } from "./erros";

const TEMPO_LIMITE_MS = 30_000;

export interface OpcoesDeRequisicao<T> {
  corpo?: unknown;
  /** Confere o formato da resposta. Sem ele, o corpo da resposta é ignorado. */
  ler?: (dados: unknown) => T;
  /** Permite cancelar (ex.: a tela foi fechada). */
  sinal?: AbortSignal;
  tempoLimiteMs?: number;
}

type AoPerderSessao = () => void;
let aoPerderSessao: AoPerderSessao | null = null;

/**
 * Tratamento central de 401: a sessão registra aqui o que fazer quando a API
 * disser que não há mais login. Assim nenhuma tela precisa repetir essa lógica.
 */
export function registrarPerdaDeSessao(funcao: AoPerderSessao): () => void {
  aoPerderSessao = funcao;
  return () => {
    if (aoPerderSessao === funcao) aoPerderSessao = null;
  };
}

/** Faz uma chamada à API. Em qualquer falha, lança ErroApi. */
export async function requisitar<T = void>(
  metodo: "GET" | "POST" | "PUT" | "DELETE",
  caminho: `/${string}`,
  { corpo, ler, sinal, tempoLimiteMs = TEMPO_LIMITE_MS }: OpcoesDeRequisicao<T> = {},
): Promise<T> {
  const limite = AbortSignal.timeout(tempoLimiteMs);
  let resposta: Response;
  let texto: string;
  try {
    resposta = await fetch(URL_DA_API + caminho, {
      method: metodo,
      credentials: "include", // envia o cookie de sessão (HttpOnly)
      cache: "no-store",
      headers: corpo === undefined ? {} : { "Content-Type": "application/json" },
      body: corpo === undefined ? null : JSON.stringify(corpo),
      signal: sinal ? AbortSignal.any([sinal, limite]) : limite,
    });
    texto = await resposta.text();
  } catch {
    if (sinal?.aborted) throw erroLocal("CANCELADA");
    if (limite.aborted) throw erroLocal("TEMPO_ESGOTADO");
    throw erroLocal("SEM_CONEXAO");
  }

  const dados = interpretarJson(texto);
  if (!resposta.ok) {
    const erro = criarErro(resposta, dados);
    if (erro.codigo === "UNAUTHORIZED") aoPerderSessao?.();
    throw erro;
  }
  if (!ler) return undefined as T;
  try {
    return ler(dados);
  } catch {
    throw erroLocal("RESPOSTA_INESPERADA", resposta.status);
  }
}

/** Devolve null se não for JSON (ex.: página de erro da hospedagem). */
function interpretarJson(texto: string): unknown {
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

function criarErro(resposta: Response, dados: unknown): ErroApi {
  const detalhe = ehObjeto(dados) && ehObjeto(dados.error) ? dados.error : null;
  if (detalhe && ehCodigoDaApi(detalhe.code) && typeof detalhe.message === "string") {
    let mensagem = detalhe.message;
    if (detalhe.code === "INTERNAL_ERROR") {
      mensagem = "O servidor teve um problema. Tente de novo em alguns minutos.";
    }
    if (detalhe.code === "TOO_MANY_REQUESTS") {
      mensagem += textoDeEspera(resposta.headers.get("Retry-After"));
    }
    return new ErroApi(detalhe.code, mensagem, resposta.status);
  }
  // Sem o formato da API: 502 da hospedagem, 405 em texto, página HTML...
  return erroLocal(
    resposta.status >= 500 ? "SERVIDOR_INDISPONIVEL" : "RESPOSTA_INESPERADA",
    resposta.status,
  );
}

/**
 * Transforma Retry-After (segundos) em texto. O header pode não estar visível
 * quando a API fica em outro endereço; nesse caso a mensagem segue sem o tempo.
 */
function textoDeEspera(retryAfter: string | null): string {
  if (!retryAfter || !/^\d+$/.test(retryAfter)) return "";
  const minutos = Math.ceil(Number(retryAfter) / 60);
  if (minutos <= 1) return " Você pode tentar de novo em cerca de 1 minuto.";
  return ` Você pode tentar de novo em cerca de ${minutos} minutos.`;
}

export function ehObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null;
}

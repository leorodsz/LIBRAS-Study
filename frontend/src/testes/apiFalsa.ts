import { vi } from "vitest";

type Resposta = Response | Error | Promise<Response>;
type Rotas = Record<string, (corpo: unknown) => Resposta>;

export interface Chamada {
  rota: string;
  corpo: unknown;
  opcoes: RequestInit;
}

/**
 * Troca o fetch por uma API de mentira. As rotas usam o formato "MÉTODO /caminho"
 * e podem ser alteradas durante o teste. Uma rota não prevista falha o teste.
 */
export function criarApiFalsa(rotas: Rotas) {
  const chamadas: Chamada[] = [];
  vi.stubGlobal("fetch", async (url: string, opcoes: RequestInit = {}) => {
    const rota = `${opcoes.method ?? "GET"} ${url.replace(/^\/api/, "")}`;
    const corpo: unknown = typeof opcoes.body === "string" ? JSON.parse(opcoes.body) : undefined;
    chamadas.push({ rota, corpo, opcoes });
    const responder = rotas[rota];
    if (!responder) throw new Error(`rota não prevista no teste: ${rota}`);
    const resposta = await responder(corpo);
    opcoes.signal?.throwIfAborted(); // como o fetch de verdade
    if (resposta instanceof Error) throw resposta;
    return resposta;
  });
  const contar = (rota: string) => chamadas.filter((chamada) => chamada.rota === rota).length;
  return { rotas, chamadas, contar };
}

export const json = (status: number, corpo: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });

export const erro = (
  status: number,
  code: string,
  message: string,
  headers: Record<string, string> = {},
) => json(status, { error: { code, message } }, headers);

export const semConteudo = () => new Response(null, { status: 204 });

export const ANA = { id: 7, nome: "Ana", email: "ana@exemplo.com" };
export const comLogin = () => json(200, { user: ANA });
export const semLogin = () => erro(401, "UNAUTHORIZED", "Faça login para continuar");
export const semInternet = () => new TypeError("Failed to fetch");

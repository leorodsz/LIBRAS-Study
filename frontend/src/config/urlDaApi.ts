// Usado pelo site (src/config/index.ts) e pelo build (vite.config.ts), para
// que os dois entendam VITE_API_URL do mesmo jeito.

export interface UrlDaApi {
  /** Prefixo das chamadas, sem barra no final. Ex.: "/api" ou "https://api.exemplo.com". */
  base: string;
  /** Origem da API quando ela fica em outro endereço; null se for a mesma do site. */
  origemExterna: string | null;
}

const PADRAO = "/api";
const ENDERECOS_LOCAIS = ["localhost", "127.0.0.1", "[::1]"];

export function lerUrlDaApi(valor: string | undefined): UrlDaApi {
  const texto = (valor ?? "").trim().replace(/\/+$/, "") || PADRAO;

  // Caminho na mesma origem ("/api"). "//site" é outro site, não um caminho.
  if (texto.startsWith("/") && !texto.startsWith("//")) {
    return { base: texto, origemExterna: null };
  }

  let url: URL;
  try {
    url = new URL(texto);
  } catch {
    throw new Error(`VITE_API_URL inválida: "${texto}". Use /api ou https://endereco-da-api`);
  }
  // Sem HTTPS, a senha viajaria aberta pela rede.
  const local = url.protocol === "http:" && ENDERECOS_LOCAIS.includes(url.hostname);
  if (url.protocol !== "https:" && !local) {
    throw new Error("VITE_API_URL precisa usar https:// (http:// só é aceito em localhost)");
  }
  return { base: texto, origemExterna: url.origin };
}

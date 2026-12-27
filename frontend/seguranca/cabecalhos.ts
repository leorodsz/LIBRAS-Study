// Fonte única dos headers de segurança. O build gera com eles o arquivo
// dist/_headers (formato do Cloudflare Pages) e o `npm run preview` aplica os
// mesmos valores, para testarmos o site com a proteção ligada de verdade.

export type Cabecalhos = Record<string, string>;

/**
 * Content-Security-Policy: a lista do que a página pode carregar. Tudo começa
 * bloqueado ('none') e só o necessário é liberado.
 */
export function montarCsp(origemDaApi: string | null): string {
  const conexoes = ["'self'", origemDaApi].filter(Boolean).join(" ");
  return [
    "default-src 'none'",
    // 'wasm-unsafe-eval' só permite compilar WebAssembly (o MediaPipe precisa).
    // Não libera eval() nem scripts escritos dentro do HTML.
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self'",
    "img-src 'self'",
    "font-src 'self'",
    // Mesmo que um script malicioso rodasse, ele não teria para onde enviar dados.
    `connect-src ${conexoes}`,
    // Os formulários são enviados por fetch; envio "nativo" nunca deve acontecer.
    "form-action 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export function cabecalhosDeSeguranca(origemDaApi: string | null): Cabecalhos {
  return {
    "Content-Security-Policy": montarCsp(origemDaApi),
    // Câmera só para o próprio site; o resto não é usado, então fica proibido.
    "Permissions-Policy":
      "camera=(self), microphone=(), geolocation=(), payment=(), usb=(), display-capture=()",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Strict-Transport-Security": "max-age=31536000",
  };
}

/** Conteúdo do arquivo _headers do Cloudflare Pages. */
export function gerarArquivoHeaders(origemDaApi: string | null): string {
  const linhas = Object.entries(cabecalhosDeSeguranca(origemDaApi)).map(
    ([nome, valor]) => `  ${nome}: ${valor}`,
  );
  return [
    "# Gerado no build a partir de seguranca/cabecalhos.ts",
    "/*",
    ...linhas,
    "",
    "# O nome destes arquivos muda quando o conteúdo muda: podem ficar em cache.",
    "/assets/*",
    "  Cache-Control: public, max-age=31536000, immutable",
    "",
    "/modelos/*",
    "  Cache-Control: public, max-age=604800",
    "",
  ].join("\n");
}

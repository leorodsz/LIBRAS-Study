import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cabecalhosDeSeguranca, gerarArquivoHeaders, montarCsp } from "./cabecalhos.ts";

// O `npm test` roda sempre a partir da pasta frontend/.
const lerArquivo = (caminho: string) => readFileSync(caminho, "utf8");

describe("headers de segurança", () => {
  it("a CSP bloqueia tudo por padrão e não aceita código embutido", () => {
    const csp = montarCsp(null);
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval';");
    expect(csp).toContain("connect-src 'self';");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toMatch(/unsafe-inline|'unsafe-eval'|\*|data:|blob:/);
  });

  it("libera conexão com a API só quando ela fica em outro endereço", () => {
    expect(montarCsp("https://api.exemplo.com")).toContain(
      "connect-src 'self' https://api.exemplo.com;",
    );
  });

  it("libera a câmera só para o próprio site", () => {
    const politica = cabecalhosDeSeguranca(null)["Permissions-Policy"];
    expect(politica).toContain("camera=(self)");
    expect(politica).toContain("microphone=()");
  });

  it("o arquivo da hospedagem leva todos os headers", () => {
    const arquivo = gerarArquivoHeaders(null);
    for (const [nome, valor] of Object.entries(cabecalhosDeSeguranca(null))) {
      expect(arquivo).toContain(`\n  ${nome}: ${valor}\n`);
    }
  });
});

describe("dependências", () => {
  it("o MediaPipe instalado não envia métricas a terceiros", () => {
    // Desde a versão 1.0 o pacote manda dados de uso para o Google. Se este
    // teste falhar depois de uma atualização, NÃO publique: veja o README.
    const pacote = lerArquivo("node_modules/@mediapipe/tasks-vision/vision_bundle.mjs");
    expect(pacote).not.toMatch(/https?:\/\/[\w.-]*googleapis\.com/);
  });

  it("index.html não carrega nada de outros sites nem script embutido", () => {
    const html = lerArquivo("index.html");
    expect(html).not.toMatch(/(src|href)="(https?:)?\/\//);
    expect(html).not.toMatch(/<script(?![^>]*src=)/);
  });
});

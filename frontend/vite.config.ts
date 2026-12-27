import { existsSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { loadEnv, type Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { cabecalhosDeSeguranca, gerarArquivoHeaders } from "./seguranca/cabecalhos.ts";
import { lerUrlDaApi } from "./src/config/urlDaApi.ts";

const CAMINHO_DO_MODELO = "public/modelos/hand_landmarker.task";

/** Inclui dist/_headers no build e avisa se o modelo não foi baixado. */
function publicacaoSegura(origemDaApi: string | null): Plugin {
  return {
    name: "publicacao-segura",
    apply: "build",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "_headers",
        source: gerarArquivoHeaders(origemDaApi),
      });
      if (!existsSync(CAMINHO_DO_MODELO)) {
        this.warn(
          "modelo de reconhecimento ausente: a prática não vai funcionar neste build. " +
            "Para publicar, use `npm run build:producao`.",
        );
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ["VITE_", "API_"]);
  const { origemExterna } = lerUrlDaApi(env.VITE_API_URL);

  // O navegador conversa só com o Vite, que repassa /api para a API em Go.
  // Assim cookie, CORS e CSRF funcionam como se tudo fosse um site só.
  const proxy = {
    "/api": {
      target: env.API_PROXY_ALVO || "http://localhost:8080",
      changeOrigin: false,
      rewrite: (caminho: string) => caminho.replace(/^\/api/, ""),
    },
  };

  return {
    plugins: [react(), publicacaoSegura(origemExterna)],
    server: { port: 5173, strictPort: true, proxy },
    preview: {
      port: 4173,
      strictPort: true,
      proxy,
      headers: cabecalhosDeSeguranca(origemExterna),
    },
    build: {
      // Sem arquivos embutidos como data: a CSP não precisa abrir exceção para eles.
      assetsInlineLimit: 0,
      // Lista as licenças das bibliotecas incluídas, como elas exigem.
      license: { fileName: "licencas.md" },
    },
    test: {
      environment: "jsdom",
      setupFiles: "./src/testes/preparar.ts",
      restoreMocks: true,
    },
  };
});

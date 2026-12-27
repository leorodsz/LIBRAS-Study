import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig(
  { ignores: ["dist", "node_modules", "public"] },
  js.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      // onSubmit={async ...} é seguro: os erros são tratados dentro de useEnvio.
      "@typescript-eslint/no-misused-promises": [
        "error",
        { checksVoidReturn: { attributes: false } },
      ],
      // Nada de escrever dados no console de quem usa o site.
      "no-console": "error",
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: { globals: globals.browser },
    rules: {
      // Regras de segurança do projeto (ver README).
      "no-restricted-globals": [
        "error",
        { name: "localStorage", message: "Não guarde dados no navegador: use a sessão (GET /me)." },
        { name: "sessionStorage", message: "Não guarde dados no navegador: use a sessão (GET /me)." },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
          message: "Abre brecha para XSS. Deixe o React escapar o texto.",
        },
        {
          selector: "MemberExpression[property.name=/^(innerHTML|outerHTML|localStorage|sessionStorage)$/]",
          message: "Proibido por segurança (ver README).",
        },
      ],
    },
  },
  {
    files: ["scripts/**/*.mjs"],
    languageOptions: { globals: globals.node },
  },
);

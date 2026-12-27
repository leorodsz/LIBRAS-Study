import { screen } from "@testing-library/react";
import axe from "axe-core";
import { expect, it } from "vitest";
import { abrirSite } from "./abrirSite";
import { comLogin, criarApiFalsa, semLogin } from "./apiFalsa";

// Verifica o que dá para checar sem desenhar a página (rótulos, papéis, ordem
// de títulos). Contraste e tamanho precisam de um navegador de verdade.
it.each([
  ["/", semLogin, "Aprenda sinais de LIBRAS com a câmera"],
  ["/praticar", semLogin, "Praticar"],
  ["/cadastro", semLogin, "Criar conta"],
  ["/entrar", semLogin, "Entrar"],
  ["/conta", comLogin, "Minha conta"],
  ["/nao-existe", semLogin, "Página não encontrada"],
])("%s não tem problemas de acessibilidade", async (caminho, sessao, titulo) => {
  criarApiFalsa({ "GET /me": sessao });
  const { container } = abrirSite(caminho);
  await screen.findByRole("heading", { level: 1, name: titulo });
  const { violations } = await axe.run(container, {
    rules: { "color-contrast": { enabled: false } },
  });
  expect(violations.map(({ id, nodes }) => ({ id, onde: nodes[0]?.html }))).toEqual([]);
});

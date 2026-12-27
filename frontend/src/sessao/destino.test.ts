import { describe, expect, it } from "vitest";
import { destinoInterno } from "./destino";

describe("destinoInterno", () => {
  it.each(["/conta", "/praticar?x=1", "/"])("aceita o caminho do site %s", (caminho) => {
    expect(destinoInterno(caminho)).toBe(caminho);
  });

  it.each([
    "https://site-falso.com",
    "//site-falso.com",
    "/\\site-falso.com",
    "/\t/site-falso.com",
    "javascript:alert(1)",
    "conta",
    "",
    null,
    undefined,
    { pathname: "/conta" },
  ])("troca %j pelo destino padrão", (valor) => {
    expect(destinoInterno(valor)).toBe("/aprender");
  });
});

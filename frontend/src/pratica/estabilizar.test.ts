import { expect, it } from "vitest";
import { criarEstabilizador } from "./estabilizar";

it("só muda depois de várias leituras iguais seguidas", () => {
  const estabilizar = criarEstabilizador("nada", 3);
  const leituras = ["A", "A", "nada", "A", "A", "A", "B", "A"];
  expect(leituras.map(estabilizar)).toEqual([
    "nada",
    "nada",
    "nada",
    "nada",
    "nada",
    "A",
    "A",
    "A",
  ]);
});

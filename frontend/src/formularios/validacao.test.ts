import { describe, expect, it } from "vitest";
import { validarEmail, validarNome, validarSenhaNova } from "./validacao";

// Os mesmos limites de backend/services/password.go e serviceUser.go.
describe("validarSenhaNova", () => {
  it.each(["abcdef1!", "çãõéíóú?", "senha com espaço.", "a".repeat(71) + "!"])("aceita %j", (s) => {
    expect(validarSenhaNova(s)).toBeUndefined();
  });

  it.each([
    ["abc!", /pelo menos 8/],
    ["abcdefg1", /símbolo/],
    ["abc def 1", /símbolo/],
    ["a".repeat(72) + "!", /longa/],
    ["é".repeat(36) + "!", /longa/],
  ])("recusa %j", (senha, motivo) => {
    expect(validarSenhaNova(senha)).toMatch(motivo);
  });
});

describe("validarNome e validarEmail", () => {
  it("aceita dados comuns", () => {
    expect(validarNome(" José da Silva ")).toBeUndefined();
    expect(validarEmail(" jose+teste@exemplo.com.br ")).toBeUndefined();
  });

  it("recusa nome vazio ou com mais de 100 caracteres", () => {
    expect(validarNome("   ")).toBeDefined();
    expect(validarNome("é".repeat(100))).toBeUndefined();
    expect(validarNome("é".repeat(101))).toBeDefined();
  });

  it.each(["", "ana", "ana@", "Ana <ana@exemplo.com>", "a b@c.d"])("recusa o e-mail %j", (e) => {
    expect(validarEmail(e)).toBeDefined();
  });
});
